import { SiteNav } from "../../components/SiteNav";
import "./archive.css";
import "../photo-frames.css";

export default function PhotographyLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <>
      <SiteNav current="/photography" theme="photo" />
      {children}
    </>
  );
}
