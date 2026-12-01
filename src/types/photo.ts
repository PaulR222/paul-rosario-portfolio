export type PhotoVariant = {
  src: string;
  width: number;
};

export type PhotoFrame = {
  style: "gallery" | "color" | "metal" | "deco" | "walnut" | "stone";
  mat: "none" | "ivory" | "slate" | "linen" | "charcoal";
  accent: string;
};

export type Photo = {
  id: string;
  archiveNumber: number;
  src: string;
  videoSrc?: string;
  videoPortrait?: boolean;
  width?: number;
  height?: number;
  dateTaken?: string;
  location?: string;
  camera?: string;
  lens?: string;
  caption?: string;
  alt?: string;
  album?: string;
  featured?: boolean;
  variants?: PhotoVariant[];
  sourceHash?: string;
  frame?: PhotoFrame;
};
