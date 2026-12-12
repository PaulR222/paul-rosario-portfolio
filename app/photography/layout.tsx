import { SiteNav } from "../../components/SiteNav";

export default function PhotographyLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <>
      <SiteNav current="/photography" theme="photo" />
      {children}
    </>
  );
}
