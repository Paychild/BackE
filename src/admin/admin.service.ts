import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import type { ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { DatabaseService } from '../database/database.service.js';
import type {
  AdminCommentEntity,
  AdminOverviewEntity,
  AdminPostEntity,
  AdminUserEntity,
  PostStatus,
  UserRole,
} from './admin.entities.js';

@Injectable()
export class AdminService {
  constructor(private readonly db: DatabaseService) {}

  async getOverview(): Promise<AdminOverviewEntity> {
    const pool = this.db.getPool();

    const [[posts]] = await pool.query<RowDataPacket[]>(
      `SELECT
         COUNT(*) AS total_posts,
         SUM(CASE WHEN status = 'published' THEN 1 ELSE 0 END) AS published_posts,
         SUM(CASE WHEN status = 'draft' THEN 1 ELSE 0 END) AS draft_posts,
         COALESCE(SUM(likes), 0) AS total_likes
       FROM posts`,
    );

    const [[comments]] = await pool.query<RowDataPacket[]>(
      `SELECT COUNT(*) AS total_comments FROM comments`,
    );

    const [[users]] = await pool.query<RowDataPacket[]>(
      `SELECT
         COUNT(*) AS total_users,
         SUM(CASE WHEN role = 'admin' THEN 1 ELSE 0 END) AS admin_users
       FROM users`,
    );

    return {
      totalPosts: Number(posts?.total_posts ?? 0),
      publishedPosts: Number(posts?.published_posts ?? 0),
      draftPosts: Number(posts?.draft_posts ?? 0),
      totalLikes: Number(posts?.total_likes ?? 0),
      totalComments: Number(comments?.total_comments ?? 0),
      totalUsers: Number(users?.total_users ?? 0),
      adminUsers: Number(users?.admin_users ?? 0),
    };
  }

  async getAllPosts(): Promise<AdminPostEntity[]> {
    const [rows] = await this.db.getPool().query<AdminPostEntity[]>(
      `SELECT
         p.id,
         p.author_id,
         u.name AS author_name,
         p.title,
         p.slug,
         p.excerpt,
         p.cover_image,
         p.category,
         p.status,
         p.likes,
         p.created_at,
         COUNT(c.id) AS comment_count
       FROM posts p
       LEFT JOIN users u ON u.id = p.author_id
       LEFT JOIN comments c ON c.post_id = p.id
       GROUP BY p.id
       ORDER BY p.created_at DESC`,
    );
    return rows;
  }

  async updatePostStatus(postId: number, status: PostStatus) {
    if (status !== 'draft' && status !== 'published') {
      throw new BadRequestException('Status must be "draft" or "published"');
    }

    const [result] = await this.db.getPool().execute<ResultSetHeader>(
      `UPDATE posts SET status = ? WHERE id = ?`,
      [status, postId],
    );

    if (result.affectedRows === 0) {
      throw new NotFoundException(`Post #${postId} not found`);
    }

    return { id: postId, status };
  }

  async deletePost(postId: number) {
    const [result] = await this.db.getPool().execute<ResultSetHeader>(
      `DELETE FROM posts WHERE id = ?`,
      [postId],
    );

    if (result.affectedRows === 0) {
      throw new NotFoundException(`Post #${postId} not found`);
    }

    return { deleted: true, id: postId };
  }

  async getAllComments(): Promise<AdminCommentEntity[]> {
    const [rows] = await this.db.getPool().query<AdminCommentEntity[]>(
      `SELECT
         c.id,
         c.post_id,
         p.title AS post_title,
         c.author_name,
         c.body,
         c.created_at
       FROM comments c
       LEFT JOIN posts p ON p.id = c.post_id
       ORDER BY c.created_at DESC`,
    );
    return rows;
  }

  async deleteComment(commentId: number) {
    const [result] = await this.db.getPool().execute<ResultSetHeader>(
      `DELETE FROM comments WHERE id = ?`,
      [commentId],
    );

    if (result.affectedRows === 0) {
      throw new NotFoundException(`Comment #${commentId} not found`);
    }

    return { deleted: true, id: commentId };
  }

  async getAllUsers(): Promise<AdminUserEntity[]> {
    const [rows] = await this.db.getPool().query<AdminUserEntity[]>(
      `SELECT
         u.id,
         u.name,
         u.email,
         u.role,
         u.bio,
         u.created_at,
         COUNT(p.id) AS post_count
       FROM users u
       LEFT JOIN posts p ON p.author_id = u.id
       GROUP BY u.id
       ORDER BY u.id ASC`,
    );
    return rows;
  }

  async updateUserRole(targetUserId: number, role: UserRole, currentAdminId: number) {
    if (role !== 'author' && role !== 'admin') {
      throw new BadRequestException('Role must be "author" or "admin"');
    }

    if (targetUserId === currentAdminId && role !== 'admin') {
      throw new BadRequestException('You cannot remove your own admin role');
    }

    const [result] = await this.db.getPool().execute<ResultSetHeader>(
      `UPDATE users SET role = ? WHERE id = ?`,
      [role, targetUserId],
    );

    if (result.affectedRows === 0) {
      throw new NotFoundException(`User #${targetUserId} not found`);
    }

    return { id: targetUserId, role };
  }
}