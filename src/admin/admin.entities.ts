import type { RowDataPacket } from 'mysql2/promise';

export type PostStatus = 'draft' | 'published';
export type UserRole = 'author' | 'admin';

export interface AdminPostEntity extends RowDataPacket {
  id: number;
  author_id: number;
  author_name: string | null;
  title: string;
  slug: string;
  excerpt: string;
  cover_image: string;
  category: string;
  status: PostStatus;
  likes: number;
  comment_count: number;
  created_at: string;
}

export interface AdminCommentEntity extends RowDataPacket {
  id: number;
  post_id: number;
  post_title: string | null;
  author_name: string;
  body: string;
  created_at: string;
}

export interface AdminUserEntity extends RowDataPacket {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  bio: string | null;
  post_count: number;
  created_at: string;
}

export interface AdminOverviewEntity {
  totalPosts: number;
  publishedPosts: number;
  draftPosts: number;
  totalLikes: number;
  totalComments: number;
  totalUsers: number;
  adminUsers: number;
}