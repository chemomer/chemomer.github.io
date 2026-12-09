import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

// Dated markdown posts — the future newsmlg2 spoke emission (issue #1) writes
// entries here. The collection is intentionally empty today.
const posts = defineCollection({
  loader: glob({
    pattern: '**/[^_]*.md',
    base: './src/content/posts',
    generateId: ({ entry }) => entry.replace(/\.md$/, ''),
  }),
  schema: z.object({
    title: z.string(),
    description: z.string(),
    date: z.coerce.date(),
    canonicalPath: z.string(),
    schemaType: z.string(),
  }),
});

export const collections = { posts };
