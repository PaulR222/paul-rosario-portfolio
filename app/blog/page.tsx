import type { Metadata } from "next";
import { SiteNav } from "../../components/SiteNav";
import "./blog.css";

export const metadata: Metadata = {
  title: "Blog — Paul Rosario",
  description: "Writing by Paul Rosario.",
};

export default function BlogPage() {
  return (
    <>
      <SiteNav current="/blog" />
      <main className="blog-page">
        <div className="blog-content">
          <h1>Blog</h1>
          <p className="blog-empty">Posts coming soon.</p>
        </div>
      </main>
    </>
  );
}
