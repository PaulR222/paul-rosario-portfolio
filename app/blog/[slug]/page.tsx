import { serif } from "../../serif";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { SiteNav } from "../../../components/SiteNav";
import { pageMetadata } from "../../../src/lib/metadata";
import { posts } from "../posts";
import "../blog.css";

export function generateStaticParams() {
  return posts.map(({ slug }) => ({ slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const post = posts.find((item) => item.slug === slug);
  if (!post) notFound();
  return pageMetadata(`/blog/${slug}`, `${post.title} | Paul Rosario`, post.excerpt);
}

export default async function BlogPostPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const post = posts.find((item) => item.slug === slug);
  if (!post) notFound();

  return (
    <>
      <SiteNav current="/blog" />
      <main className={`blog-page ${serif.variable}`}>
        <article className="blog-content blog-article">
          <Link href="/blog" className="blog-back">← All posts</Link>
          <h1>{post.title}</h1>
          <time dateTime={post.date}>{post.date}</time>
          <div className="blog-body">
            {post.paragraphs.map((paragraph, index) => <p key={index}>{paragraph}</p>)}
          </div>
        </article>
      </main>
    </>
  );
}
