export type PhotoVariant = {
  src: string;
  width: number;
};

export type PhotoFrame = {
  moulding?: keyof typeof import("../data/frame-mouldings.json");
  style: "ebony" | "brass" | "pewter" | "walnut" | "limestone" | "copper" | "bone" | "sage" | "oxblood" | "driftwood" | "graphite" | "mahogany" | "champagne" | "slate" | "terracotta" | "aluminum";
  mat: "none" | "ivory" | "slate" | "linen" | "charcoal";
  accent: string;
  width: number;
  matWidth: number;
  trim: "none" | "hairline" | "double" | "bead" | "inlay";
  corner: "square" | "soft" | "cut" | "step" | "arch" | "cove" | "leaf" | "scallop";
  angle: number;
};

export type Photo = {
  id: string;
  archiveNumber: number;
  src: string;
  videoSrc?: string;
  videoPortrait?: boolean;
  width?: number;
  height?: number;
  rotateClockwise?: boolean;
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
