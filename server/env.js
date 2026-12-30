// Loads server/.env no matter which folder you start the server from.
// It must be the first import, so the other files can read the settings.
import dotenv from 'dotenv';
import path from 'path';

export const envFile = path.join(import.meta.dirname, '.env');
dotenv.config({ path: envFile });
if (process.env.RENDER_EXTERNAL_URL) process.env.APP_URL ||= process.env.RENDER_EXTERNAL_URL;
if (process.env.NODE_ENV !== 'production') process.env.APP_URL ||= 'http://localhost:5173';
