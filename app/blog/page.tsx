import { serif } from "../serif";
import { pageMetadata } from "../../src/lib/metadata";
import Link from "next/link";
import { posts } from "./posts";
import { SiteNav } from "../../components/SiteNav";
import "./blog.css";

export const metadata = {
  ...pageMetadata("/blog", "Blog | Paul Rosario", posts.length ? "Read the latest posts by Paul Rosario." : "Posts coming soon."),
  robots: { index: posts.length > 0 },
};

export default function BlogPage() {
  return (
    <>
      <SiteNav current="/blog" />
      <main className={`blog-page ${serif.variable}`}>
        <div className="blog-content">
          <h1>Blog</h1>
          {posts.length ? (
            <ul className="blog-list">
              {[...posts].sort((a, b) => b.date.localeCompare(a.date)).map((post) => (
                <li key={post.slug}>
                  <article>
                    <time dateTime={post.date}>{post.date}</time>
                    <h2><Link href={`/blog/${post.slug}`}>{post.title}</Link></h2>
                    <p>{post.excerpt}</p>
                  </article>
                </li>
              ))}
            </ul>
          ) : <p className="blog-empty">Posts coming soon.</p>}
        </div>
      </main>
    </>
  );
}
