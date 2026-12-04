import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Req,
  UseGuards,
} from '@nestjs/common';
import { AdminGuard } from '../auth/admin.guard.js';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import type { PostStatus, UserRole } from './admin.entities.js';
import { AdminService } from './admin.service.js';

interface AuthRequest {
  user: {
    id?: number;
    sub?: number;
    email: string;
    role: UserRole;
  };
}

@Controller('admin')
@UseGuards(JwtAuthGuard, AdminGuard)
export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  @Get('overview')
  getOverview() {
    return this.adminService.getOverview();
  }

  @Get('posts')
  getPosts() {
    return this.adminService.getAllPosts();
  }

  @Patch('posts/:id/status')
  updatePostStatus(
    @Param('id', ParseIntPipe) id: number,
    @Body('status') status: PostStatus,
  ) {
    return this.adminService.updatePostStatus(id, status);
  }

  @Delete('posts/:id')
  deletePost(@Param('id', ParseIntPipe) id: number) {
    return this.adminService.deletePost(id);
  }

  @Get('comments')
  getComments() {
    return this.adminService.getAllComments();
  }

  @Delete('comments/:id')
  deleteComment(@Param('id', ParseIntPipe) id: number) {
    return this.adminService.deleteComment(id);
  }

  @Get('users')
  getUsers() {
    return this.adminService.getAllUsers();
  }

  @Patch('users/:id/role')
  updateUserRole(
    @Param('id', ParseIntPipe) id: number,
    @Body('role') role: UserRole,
    @Req() req: AuthRequest,
  ) {
    const currentAdminId = Number(req.user.id ?? req.user.sub);
    return this.adminService.updateUserRole(id, role, currentAdminId);
  }
}