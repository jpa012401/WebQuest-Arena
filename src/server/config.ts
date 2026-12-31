// `||`, because a setting left empty (PORT= npm start) counts as not set.
export const config = {
  port: Number(process.env.PORT || 3000),
  dbPath: process.env.DB_PATH || 'data/webquest.db',
  hostPin: process.env.HOST_PIN,
  publicUrl: process.env.PUBLIC_URL || undefined,
};
