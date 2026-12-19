export type BlogPost = {
  slug: string;
  title: string;
  date: string;
  excerpt: string;
  paragraphs: string[];
};

// Add published posts here. The date should use YYYY-MM-DD.
export const posts: BlogPost[] = [];
