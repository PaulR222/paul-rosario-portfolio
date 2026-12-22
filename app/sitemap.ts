import type { MetadataRoute } from "next";
import { siteUrl } from "../src/lib/metadata";
import { posts } from "./blog/posts";

export default function sitemap(): MetadataRoute.Sitemap {
  const paths = ["/", "/photography", "/golf", "/desk"];
  if (posts.length) paths.push("/blog", ...posts.map(({ slug }) => `/blog/${slug}`));
  return paths.map((path) => ({ url: new URL(path, siteUrl).href }));
}
