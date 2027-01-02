export default function Required({ children }: { children: React.ReactNode }) {
  return <span>{children}<span aria-hidden="true" className="required-mark" /></span>;
}
