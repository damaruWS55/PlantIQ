"""Bounded, anonymous Planetary Computer STAC and COG reads for Indonesian blocks."""

import base64
import io
import math
import re
import time
from datetime import datetime
from urllib.parse import urlsplit

import numpy as np
import rasterio
import shapely
from rasterio.transform import from_bounds
from rasterio.warp import reproject, transform_bounds, transform_geom
from rasterio.windows import from_bounds as window_for

PC = "https://planetarycomputer.microsoft.com/api"
S2 = "sentinel-2-l2a"
LS = "landsat-c2-l2"
BANDS = {S2: ("B02", "B03", "B04", "B08", "B11"), LS: ("blue", "green", "red", "nir08", "swir16")}
MAX_CELLS = 65536


class StopProcessing(Exception):
    """The local transfer or time allocation was reached."""


class Reader:
    def __init__(self, client, budget=96 * 1024 * 1024, seconds=600):
        self.client = client
        self.remaining = budget
        self.deadline = time.monotonic() + seconds
        self.tokens = {}

    def get(self, url, limit, headers=None):
        if self.remaining < limit or time.monotonic() >= self.deadline:
            raise StopProcessing()
        with self.client.stream("GET", url, headers=headers) as response:
            if response.status_code != (206 if headers else 200):
                raise ValueError("Public source unavailable")
            buf = bytearray()
            for part in response.iter_bytes(65536):
                self.remaining -= len(part)
                if len(buf) + len(part) > limit or time.monotonic() >= self.deadline:
                    raise StopProcessing()
                buf.extend(part)
            return bytes(buf), response.headers

    def search(self, bounds, collection):
        import json

        # Round outwards so the catalog never receives a private polygon.
        west, south, east, north = bounds
        if not (94 <= west < east <= 142 and -12 <= south < north <= 7):
            raise ValueError("Unsupported location")
        bbox = f"{math.floor(west * 10) / 10},{math.floor(south * 10) / 10},{math.ceil(east * 10) / 10},{math.ceil(north * 10) / 10}"
        raw, _ = self.get(
            f"{PC}/stac/v1/search?collections={collection}&bbox={bbox}&limit=16", 2**21
        )
        items = []
        for item in json.loads(raw)["features"][:16]:
            platform = item["properties"]["platform"]
            if item["collection"] != collection or platform not in (
                ("sentinel-2a", "sentinel-2b", "sentinel-2c")
                if collection == S2
                else ("landsat-8", "landsat-9")
            ):
                continue
            if not re.fullmatch("[A-Za-z0-9_-]{1,160}", item["id"]):
                continue
            if not shapely.geometry.shape(item["geometry"]).intersects(shapely.box(*bounds)):
                continue
            items.append(item)
        return sorted(
            items, key=lambda i: datetime.fromisoformat(i["properties"]["datetime"]), reverse=True
        )

    def asset(self, item, key):
        import json

        asset = item["assets"][key]
        href = asset["href"]
        url = urlsplit(href)
        account, container = (
            ("sentinel2l2a01", "sentinel2-l2")
            if item["collection"] == S2
            else ("landsateuwest", "landsat-c2")
        )
        if (
            url.scheme != "https"
            or url.netloc != account + ".blob.core.windows.net"
            or not url.path.startswith("/" + container + "/")
            or url.query
            or url.fragment
            or not url.path.lower().endswith(".tif")
            or ".." in url.path
        ):
            raise ValueError("Unsupported COG origin")
        if account not in self.tokens:
            raw, _ = self.get(f"{PC}/sas/v1/token/{account}/{container}", 16384)
            self.tokens[account] = json.loads(raw)["token"]
        return WindowFile(self, href + "?" + self.tokens[account])


class WindowFile(io.RawIOBase):
    """A seekable range reader. The TIFF driver sees a local name, never the signed URL."""

    def __init__(self, reader, url):
        self.reader = reader
        self.url = url
        self.pos = 0
        self.size = None
        self.pages = {}
        self.error = None

    def seekable(self):
        return True

    def readable(self):
        return True

    def tell(self):
        return self.pos

    def seek(self, offset, whence=0):
        self.pos = (0, self.pos, self.size)[whence] + offset
        if self.pos < 0:
            raise ValueError("Invalid range")
        return self.pos

    def read(self, n=-1):
        try:
            if n < 0 or n > 4 * 1024 * 1024:
                raise ValueError("Unbounded TIFF read")
            if self.size is not None:
                n = min(n, self.size - self.pos)
            if n <= 0:
                return b""
            start = self.pos
            end = start + n
            for offset, data in self.pages.items():
                if offset <= start and end <= offset + len(data):
                    self.pos = end
                    return data[start - offset : end - offset]
            amount = max(n, 65536)
            data, h = self.reader.get(
                self.url, amount, {"Range": f"bytes={start}-{start + amount - 1}"}
            )
            span, total = h["content-range"].split("/")
            if span != f"bytes {start}-{start + len(data) - 1}" or len(data) < n:
                raise ValueError("Invalid byte range")
            self.size = int(total)
            self.pages[start] = data
            self.pos = end
            return data[:n]
        except Exception as exc:
            self.error = exc
            raise

    def opener(self, name, mode="rb"):
        # Rasterio probes callable openers with a dummy path before registration.
        if str(name).replace("\\", "/") == "test/test":
            return io.BytesIO()
        if str(name).replace("\\", "/").split("/")[-1] != "block.tif":
            raise FileNotFoundError(name)
        if self.size is None:
            self.read(1)
        self.seek(0)
        return self


def indices(blue, green, red, nir, swir):
    def divide(top, bottom):
        return np.divide(
            top, bottom, out=np.full_like(top, np.nan, dtype=float), where=np.abs(bottom) > 1e-9
        )

    return {
        "NDVI": divide(nir - red, nir + red),
        "EVI": divide(2.5 * (nir - red), nir + 6 * red - 7.5 * blue + 1),
        "NDMI": divide(nir - swir, nir + swir),
        "NDWI": divide(green - nir, green + nir),
    }


def clear_pixels(collection, quality, saturation=None):
    if collection == S2:
        return np.isin(quality, [4, 5, 6])
    # QA_PIXEL bits 0–5: fill, dilation, cirrus, cloud, shadow, snow.
    # QA_RADSAT bits 1–5: SR_B2..6, bit 11: terrain occlusion.
    return ((quality & 63) == 0) & ((saturation & 0x83E) == 0)


def pixel_areas(geometry, transform, height, width):
    rows, cols = np.indices((height, width))
    x = transform.c + cols * transform.a
    y = transform.f + rows * transform.e
    cells = shapely.box(x, y + transform.e, x + transform.a, y)
    return shapely.area(shapely.intersection(geometry, cells))


def observe(reader, item, geometry):
    collection = item["collection"]
    props = item["properties"]
    resolution = 10 if collection == S2 else 30
    crs = props["proj:code"]
    if not re.fullmatch(r"EPSG:32[67](4[6-9]|5[0-4])", crs):
        raise ValueError("Unsupported projection")
    polygon = shapely.geometry.shape(transform_geom("EPSG:4326", crs, geometry))
    if not polygon.is_valid or polygon.area <= 0:
        raise ValueError("Invalid geometry")
    left, bottom, right, top = polygon.bounds
    width, height = (
        math.ceil((right - left) / resolution) + 2,
        math.ceil((top - bottom) / resolution) + 2,
    )
    if width * height > MAX_CELLS:
        raise ValueError("Block exceeds processing window")
    grid = None

    def read(key):
        nonlocal grid
        stream = reader.asset(item, key)
        try:
            with (
                rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR", GDAL_CACHEMAX=8388608),
                rasterio.open("block.tif", opener=stream.opener, driver="GTiff") as dataset,
            ):
                if (
                    dataset.crs != rasterio.crs.CRS.from_string(crs)
                    or dataset.count != 1
                    or dataset.width > 15000
                    or dataset.height > 15000
                ):
                    raise ValueError("Unexpected raster")
                src = dataset.transform
                step = 20 if key in ("SCL", "B11") else resolution
                if (
                    src.a != step
                    or src.e != -step
                    or src.b
                    or src.d
                    or max(dataset.block_shapes[0]) > 1024
                ):
                    raise ValueError("Unexpected grid")
                if grid is None:
                    col, row = dataset.index(left, top)[::-1]
                    grid = src * rasterio.Affine.translation(col, row)
                bounds = rasterio.transform.array_bounds(height, width, grid)
                win = window_for(*bounds, src)
                x, y = math.floor(win.col_off), math.floor(win.row_off)
                window = rasterio.windows.Window(
                    x,
                    y,
                    math.ceil(win.col_off + win.width) - x,
                    math.ceil(win.row_off + win.height) - y,
                )
                if window.width * window.height > MAX_CELLS * 2:
                    raise ValueError("Oversized read")
                full = rasterio.windows.Window(0, 0, dataset.width, dataset.height)
                if not rasterio.windows.intersect(window, full):
                    raise ValueError("Outside scene")
                window = window.intersection(full)
                values = dataset.read(1, window=window)
                if stream.error:
                    raise stream.error
                out = np.zeros((height, width), dtype=values.dtype)
                reproject(
                    values,
                    out,
                    src_transform=dataset.window_transform(window),
                    src_crs=crs,
                    dst_transform=grid,
                    dst_crs=crs,
                )
                return out
        finally:
            if stream.error:
                raise stream.error

    arrays = []
    valid = np.ones((height, width), dtype=bool)
    for key in BANDS[collection]:
        raw = read(key)
        band = item["assets"][key]["raster:bands"][0]
        scale, offset = band["scale"], band.get("offset", 0)
        if scale != (0.0001 if collection == S2 else 0.0000275) or offset not in (
            (-0.1, 0) if collection == S2 else (-0.2,)
        ):
            raise ValueError("Unexpected calibration")
        valid &= raw != band["nodata"]
        arrays.append(raw.astype(float) * scale + offset)
    valid &= (
        clear_pixels(S2, read("SCL"))
        if collection == S2
        else clear_pixels(LS, read("qa_pixel"), read("qa_radsat"))
    )
    areas = pixel_areas(polygon, grid, height, width)
    values = indices(*arrays)
    for value in values.values():
        valid &= np.isfinite(value)
    measured = areas * valid
    coverage = float(measured.sum() / polygon.area)
    if coverage > 1.000001:
        raise ValueError("Area mismatch")
    usable = coverage >= 0.8
    means = (
        {
            key: float(np.average(value[valid], weights=measured[valid]))
            for key, value in values.items()
        }
        if usable
        else None
    )
    extent = transform_bounds(
        crs, "EPSG:3857", *rasterio.transform.array_bounds(height, width, grid)
    )
    target = from_bounds(*extent, width, height)

    def encode(pixels):
        dest = np.zeros((height, width), dtype=np.uint8)
        reproject(
            np.where(areas > 0, pixels, 0).astype(np.uint8),
            dest,
            src_transform=grid,
            src_crs=crs,
            dst_transform=target,
            dst_crs="EPSG:3857",
        )
        return base64.b64encode(dest.tobytes()).decode("ascii")

    preview = {
        "width": width,
        "height": height,
        "extent": extent,
        "quality": encode(np.where(valid, 1, 2)),
    }
    if usable:
        for key, value in values.items():
            preview[key] = encode(
                np.where(valid, 1 + np.rint((np.clip(value, -1, 1) + 1) * 127), 0)
            )
    return dict(
        scene=item["id"],
        source=collection,
        platform=props["platform"],
        captured=props["datetime"],
        resolution=resolution,
        coverage=min(1.0, coverage),
        means=means,
        preview=preview,
    )
