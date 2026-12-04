import {
  BadRequestException,
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { ResultSetHeader, RowDataPacket } from 'mysql2';
import { DatabaseService } from '../database/database.service.js';

@Injectable()
export class AuthService {
  constructor(
    private readonly db: DatabaseService,
    private readonly jwtService: JwtService,
  ) {}

  async register(name: string, email: string, password: string, bio?: string) {
    if (!name?.trim() || !email?.trim() || !password || password.length < 6) {
      throw new BadRequestException(
        'Name, email, and a password of at least 6 characters are required',
      );
    }

    const pool = this.db.getPool();
    const normalizedEmail = email.trim().toLowerCase();

    const [existing] = await pool.query<RowDataPacket[]>(
      'SELECT id FROM users WHERE email = ?',
      [normalizedEmail],
    );
    if (existing.length > 0) {
      throw new ConflictException('An account with this email already exists');
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const defaultBio = bio?.trim() || 'Writer & Creator on Inkwell';
    const defaultRole = 'author';

    const [result] = await pool.query<ResultSetHeader>(
      'INSERT INTO users (name, email, password_hash, bio, role) VALUES (?, ?, ?, ?, ?)',
      [name.trim(), normalizedEmail, passwordHash, defaultBio, defaultRole],
    );

    const user = {
      id: result.insertId,
      name: name.trim(),
      email: normalizedEmail,
      bio: defaultBio,
      role: defaultRole,
    };

    const access_token = await this.jwtService.signAsync({
      sub: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
    });

    return { access_token, user };
  }

  async login(email: string, password: string) {
    if (!email?.trim() || !password) {
      throw new BadRequestException('Email and password are required');
    }

    const pool = this.db.getPool();
    const [rows] = await pool.query<RowDataPacket[]>(
      'SELECT id, name, email, password_hash, bio, role FROM users WHERE email = ?',
      [email.trim().toLowerCase()],
    );

    const user = rows[0];
    if (!user) {
      throw new UnauthorizedException('Invalid email or password');
    }

    const isMatch = await bcrypt.compare(password, user.password_hash);
    if (!isMatch) {
      throw new UnauthorizedException('Invalid email or password');
    }

    const role = user.role || 'author';

    const access_token = await this.jwtService.signAsync({
      sub: user.id,
      email: user.email,
      name: user.name,
      role,
    });

    return {
      access_token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        bio: user.bio,
        role,
      },
    };
  }

  async getMe(userId: number) {
    const pool = this.db.getPool();
    const [rows] = await pool.query<RowDataPacket[]>(
      'SELECT id, name, email, bio, role, created_at FROM users WHERE id = ?',
      [userId],
    );
    return rows[0] || null;
  }
}