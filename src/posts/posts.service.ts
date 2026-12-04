import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ResultSetHeader, RowDataPacket } from 'mysql2';
import { DatabaseService } from '../database/database.service.js';

export interface PostInput {
  title: string;
  excerpt: string;
  content: string;
  cover_image?: string;
  category?: string;
  status?: 'draft' | 'published';
}

@Injectable()
export class PostsService {
  constructor(private readonly db: DatabaseService) {}

  private buildSlug(title: string): string {
    const base = title
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9\s-]/g, '')
      .replace(/\s+/g, '-')
      .replace(/-+/g, '-');
    const suffix = Math.random().toString(36).substring(2, 6);
    return `${base}-${suffix}`;
  }

  async findAllPublished(category?: string, search?: string) {
    const pool = this.db.getPool();
    const conditions: string[] = ["p.status = 'published'"];
    const params: unknown[] = [];

    if (category && category !== 'All') {
      conditions.push('p.category = ?');
      params.push(category);
    }

    if (search?.trim()) {
      conditions.push('(p.title LIKE ? OR p.excerpt LIKE ? OR u.name LIKE ?)');
      const term = `%${search.trim()}%`;
      params.push(term, term, term);
    }

    const sql = `
      SELECT 
        p.id, p.title, p.slug, p.excerpt, p.cover_image, 
        p.category, p.status, p.likes, p.created_at,
        u.id AS author_id, u.name AS author_name, u.bio AS author_bio,
        (SELECT COUNT(*) FROM comments c WHERE c.post_id = p.id) AS comment_count
      FROM posts p
      JOIN users u ON p.author_id = u.id
      WHERE ${conditions.join(' AND ')}
      ORDER BY p.created_at DESC
    `;

    const [rows] = await pool.query<RowDataPacket[]>(sql, params);
    return rows;
  }

  async findMine(authorId: number) {
    const pool = this.db.getPool();
    const [rows] = await pool.query<RowDataPacket[]>(
      `
      SELECT 
        p.*,
        (SELECT COUNT(*) FROM comments c WHERE c.post_id = p.id) AS comment_count
      FROM posts p
      WHERE p.author_id = ?
      ORDER BY p.updated_at DESC
      `,
      [authorId],
    );
    return rows;
  }

  async findBySlug(slug: string) {
    const pool = this.db.getPool();
    const [rows] = await pool.query<RowDataPacket[]>(
      `
      SELECT 
        p.*,
        u.name AS author_name,
        u.bio AS author_bio
      FROM posts p
      JOIN users u ON p.author_id = u.id
      WHERE p.slug = ?
      `,
      [slug],
    );

    if (!rows[0]) {
      throw new NotFoundException('Article not found');
    }
    return rows[0];
  }

  async create(authorId: number, dto: PostInput) {
    if (!dto.title?.trim() || !dto.content?.trim()) {
      throw new BadRequestException('Title and content are required');
    }

    const slug = this.buildSlug(dto.title);
    const excerpt =
      dto.excerpt?.trim() ||
      dto.content.replace(/[#*_`>-]/g, '').slice(0, 180).trim() + '...';
    const coverImage =
      dto.cover_image?.trim() ||
      'https://images.unsplash.com/photo-1499750310107-5fef28a66643?w=1200';
    const category = dto.category?.trim() || 'Technology';
    const status = dto.status === 'draft' ? 'draft' : 'published';

    const pool = this.db.getPool();
    const [result] = await pool.query<ResultSetHeader>(
      `INSERT INTO posts (author_id, title, slug, excerpt, content, cover_image, category, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        authorId,
        dto.title.trim(),
        slug,
        excerpt,
        dto.content,
        coverImage,
        category,
        status,
      ],
    );

    return {
      id: result.insertId,
      slug,
      title: dto.title.trim(),
      status,
    };
  }

  async update(postId: number, authorId: number, dto: Partial<PostInput>) {
    const pool = this.db.getPool();
    const [existing] = await pool.query<RowDataPacket[]>(
      'SELECT * FROM posts WHERE id = ?',
      [postId],
    );

    const post = existing[0];
    if (!post) throw new NotFoundException('Post not found');
    if (post.author_id !== authorId) {
      throw new ForbiddenException('You can only edit your own posts');
    }

    const updated = {
      title: dto.title?.trim() ?? post.title,
      excerpt: dto.excerpt?.trim() ?? post.excerpt,
      content: dto.content ?? post.content,
      cover_image: dto.cover_image?.trim() ?? post.cover_image,
      category: dto.category?.trim() ?? post.category,
      status:
        dto.status === 'draft' || dto.status === 'published'
          ? dto.status
          : post.status,
    };

    await pool.query<ResultSetHeader>(
      `UPDATE posts 
       SET title = ?, excerpt = ?, content = ?, cover_image = ?, category = ?, status = ?
       WHERE id = ?`,
      [
        updated.title,
        updated.excerpt,
        updated.content,
        updated.cover_image,
        updated.category,
        updated.status,
        postId,
      ],
    );

    return { id: postId, slug: post.slug, ...updated };
  }

  async remove(postId: number, authorId: number) {
    const pool = this.db.getPool();
    const [existing] = await pool.query<RowDataPacket[]>(
      'SELECT author_id FROM posts WHERE id = ?',
      [postId],
    );

    if (!existing[0]) throw new NotFoundException('Post not found');
    if (existing[0].author_id !== authorId) {
      throw new ForbiddenException('You can only delete your own posts');
    }

    await pool.query<ResultSetHeader>('DELETE FROM posts WHERE id = ?', [postId]);
    return { deleted: true, id: postId };
  }

  async incrementLike(postId: number) {
    const pool = this.db.getPool();
    await pool.query<ResultSetHeader>(
      'UPDATE posts SET likes = likes + 1 WHERE id = ?',
      [postId],
    );
    const [rows] = await pool.query<RowDataPacket[]>(
      'SELECT id, likes FROM posts WHERE id = ?',
      [postId],
    );
    if (!rows[0]) throw new NotFoundException('Post not found');
    return rows[0];
  }
}