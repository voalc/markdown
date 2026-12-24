// Run in the terminal: npm run convert
import { convertAll } from '@voalc/markdown-studio';

console.log(convertAll('**Build passed** on `main`', ['slack', 'discord']));
