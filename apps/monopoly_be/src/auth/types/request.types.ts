/**
 * Type cho Express Request sau khi JwtAuthGuard đã xác thực JWT.
 * Dùng thay cho `req: any` ở Controller/Guard có @UseGuards(JwtAuthGuard).
 */
export interface AuthenticatedRequest extends Request {
  user: {
    userId: string;
    email: string;
    username: string;
  };
}
