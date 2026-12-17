import 'dotenv/config';

export const config = {
  port: Number(process.env.PORT ?? 3000),
  databaseUrl: process.env.DATABASE_URL ?? 'postgres://postgres:postgres@localhost:5432/toolrent',
  jwtSecret: process.env.JWT_SECRET ?? 'dev-secret-change-me',
  // Доки не реалізована модерація (Спринт 3), нові оголошення можна публікувати одразу
  toolsAutoApprove: process.env.TOOLS_AUTO_APPROVE === 'true',
  jwtExpiresIn: '7d' as const,
};
