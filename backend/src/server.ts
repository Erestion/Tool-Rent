import { createApp } from './app.js';
import { config } from './config.js';

createApp().listen(config.port, () => {
  console.log(`ToolRent API: http://localhost:${config.port}`);
});
