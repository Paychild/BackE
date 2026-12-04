import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ResultSetHeader, RowDataPacket } from 'mysql2';
import { DatabaseService } from '../database/database.service.js';

@Injectable()
export class CommentsService {
  constructor(private readonly db: DatabaseService) {}

  async findByPost(postId: number) {
    const pool = this.db.getPool();
    const [rows] = await pool.query<RowDataPacket[]>(
      'SELECT id, post_id, author_name, body, created_at FROM comments WHERE post_id = ? ORDER BY created_at DESC',
      [postId],
    );
    return rows;
  }

  async create(postId: number, authorName: string, body: string) {
    if (!authorName?.trim() || !body?.trim()) {
      throw new BadRequestException('Name and comment body are required');
    }

    const pool = this.db.getPool();
    const [postExists] = await pool.query<RowDataPacket[]>(
      'SELECT id FROM posts WHERE id = ?',
      [postId],
    );
    if (!postExists[0]) {
      throw new NotFoundException('Post not found');
    }

    const [result] = await pool.query<ResultSetHeader>(
      'INSERT INTO comments (post_id, author_name, body) VALUES (?, ?, ?)',
      [postId, authorName.trim(), body.trim()],
    );

    return {
      id: result.insertId,
      post_id: postId,
      author_name: authorName.trim(),
      body: body.trim(),
      created_at: new Date().toISOString(),
    };
  }
}