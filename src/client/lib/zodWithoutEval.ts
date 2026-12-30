import { z } from 'zod';

// Zod would try `eval`, which the server's content policy blocks and reports in the console.
z.config({ jitless: true });
