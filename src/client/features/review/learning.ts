import type { Review } from '../../../shared/contracts/game.ts';
import type { Question } from '../../../shared/contracts/question.ts';
import { REALMS, type QuestionType, type RealmId } from '../../../shared/rules/constants.ts';

export type ReviewAnswer = Review['answers'][number];

const TYPE_TAGS: Record<QuestionType, string> = {
  mcq: 'Concept Check',
  truefalse: 'Quick Knowledge',
  code: 'Code Practice',
  dragdrop: 'Sequencing',
  spoterror: 'Debugging',
  outputpredict: 'Code Reading',
  matching: 'Connecting Ideas',
  multiblanks: 'Code Practice',
  visualmatch: 'Visual CSS',
};

const SUB_TOPICS: Record<RealmId, string[]> = {
  1: ['Semantic HTML', 'Document Structure', 'Accessibility'],
  2: ['Selectors', 'Properties', 'Cascade'],
  3: ['Margin', 'Padding', 'Display'],
  4: ['Utility Classes', 'Responsive Prefixes'],
  5: ['Media Queries', 'Mobile First', 'Viewport'],
  6: ['DOM Methods', 'Events', 'Selectors'],
  7: ['User Experience', 'SEO', 'Best Practices'],
  8: ['Architecture', 'Pattern', 'Accessibility'],
  9: ['SQL Injection', 'XSS', 'Passwords'],
};

const TIPS: Record<RealmId, string[]> = {
  1: [
    'Use semantic HTML elements like <header>, <nav>, <main>, and <footer> to improve accessibility and SEO.',
    'Always include the alt attribute on images for accessibility.',
    'Use <article> for self-contained content that could stand alone.',
    'The <section> element should always have a heading.',
    'Form labels with the "for" attribute improve usability and accessibility.'
  ],
  2: [
    'Remember: ID selectors (#) have higher specificity than class selectors (.).',
    'Use CSS custom properties (variables) for consistent theming.',
    'The "inherit" keyword can be useful to force child elements to match their parent.',
    'Combine multiple selectors with commas to apply the same styles to different elements.',
    'Use shorthand properties like "margin: 10px 20px" to write cleaner CSS.'
  ],
  3: [
    'Remember: margin is outside the border, padding is inside.',
    'Use box-sizing: border-box to make width calculations more intuitive.',
    'Margin collapse only happens vertically, not horizontally.',
    'Use "display: flex" or "display: grid" for modern layouts instead of floats.',
    'Auto margins can center block elements horizontally.'
  ],
  4: [
    'Tailwind uses mobile-first responsive design - base classes apply to all sizes.',
    'Use the "hover:" prefix for hover states without writing custom CSS.',
    'The "space-y-4" utility adds vertical spacing between child elements.',
    'Combine utilities like "px-4 py-2" for quick padding.',
    'Use "flex items-center justify-between" for common header layouts.'
  ],
  5: [
    'Design mobile-first, then add larger breakpoints.',
    'Use relative units (em, rem, %) instead of fixed pixels for better responsiveness.',
    'The viewport meta tag is essential for mobile responsiveness.',
    'Test your layouts at common breakpoints: 320px, 768px, 1024px, 1440px.',
    'Use CSS Grid for two-dimensional layouts, Flexbox for one-dimensional.'
  ],
  6: [
    'Use addEventListener instead of inline event handlers for better separation of concerns.',
    'querySelector returns the first match, querySelectorAll returns all matches.',
    'Always check if an element exists before manipulating it to avoid errors.',
    "Use const for variables that won't be reassigned, let for those that will.",
    'Event delegation can improve performance when handling events on many elements.'
  ],
  7: [
    'Aim for a page load time under 3 seconds for better user experience.',
    'Use descriptive, keyword-rich meta titles and descriptions.',
    'Ensure sufficient color contrast for accessibility (WCAG AA minimum).',
    'Structure content with proper heading hierarchy (h1 > h2 > h3).',
    'Use lazy loading for images below the fold to improve initial load time.'
  ],
  8: [
    'Never trust a price, a score or a permission that comes from the browser. Check it on the server.',
    'Keep display, business rules and data access in separate parts, so each can change on its own.',
    'Choose a design pattern because it solves a problem you have, not because you know it.',
    'If you need the word "and" to describe a function, it may be doing too much.',
    'Use a native HTML element before you add ARIA to a <div>.'
  ],
  9: [
    'Treat everything that comes from the browser as untrusted, including hidden fields and cookies.',
    'Put values into SQL with placeholders, never by joining strings.',
    'Use textContent for text from users. innerHTML can run code hidden inside it.',
    'Being logged in is not permission. Check who owns a record each time it is requested.',
    'When two requests can arrive together, do the check and the change in one step.'
  ],
};

type LearningLink = { title: string; url: string; icon: string };
const LINKS: Record<RealmId, LearningLink[]> = {
  1: [
    { title: 'MDN HTML Guide', url: 'https://developer.mozilla.org/en-US/docs/Learn/HTML', icon: '📖' },
    { title: 'HTML5 Reference', url: 'https://developer.mozilla.org/en-US/docs/Web/HTML/Element', icon: '🔍' },
    { title: 'W3Schools HTML', url: 'https://www.w3schools.com/html/', icon: '🎓' }
  ],
  2: [
    { title: 'MDN CSS Guide', url: 'https://developer.mozilla.org/en-US/docs/Learn/CSS', icon: '📖' },
    { title: 'CSS Tricks', url: 'https://css-tricks.com/', icon: '💡' },
    { title: 'W3Schools CSS', url: 'https://www.w3schools.com/css/', icon: '🎓' }
  ],
  3: [
    { title: 'Box Model Guide', url: 'https://developer.mozilla.org/en-US/docs/Learn/CSS/Building_blocks/The_box_model', icon: '📦' },
    { title: 'CSS Layout', url: 'https://developer.mozilla.org/en-US/docs/Learn/CSS/CSS_layout', icon: '📐' },
    { title: 'Flexbox Guide', url: 'https://css-tricks.com/snippets/css/a-guide-to-flexbox/', icon: '🧩' }
  ],
  4: [
    { title: 'Tailwind Docs', url: 'https://tailwindcss.com/docs', icon: '🌀' },
    { title: 'Tailwind Cheatsheet', url: 'https://nerdcave.com/tailwind-cheat-sheet', icon: '📋' },
    { title: 'Tailwind Play', url: 'https://play.tailwindcss.com/', icon: '🎮' }
  ],
  5: [
    { title: 'Responsive Design', url: 'https://developer.mozilla.org/en-US/docs/Learn/CSS/CSS_layout/Responsive_Design', icon: '📱' },
    { title: 'Media Queries', url: 'https://developer.mozilla.org/en-US/docs/Web/CSS/CSS_media_queries', icon: '🔍' },
    { title: 'Mobile First', url: 'https://www.freecodecamp.org/news/what-is-mobile-first-design/', icon: '📲' }
  ],
  6: [
    { title: 'MDN JavaScript', url: 'https://developer.mozilla.org/en-US/docs/Learn/JavaScript', icon: '📖' },
    { title: 'DOM Manipulation', url: 'https://developer.mozilla.org/en-US/docs/Learn/JavaScript/Client-side_web_APIs/Manipulating_documents', icon: '🔧' },
    { title: 'JavaScript.info', url: 'https://javascript.info/', icon: '💡' }
  ],
  7: [
    { title: 'UX Best Practices', url: 'https://www.nngroup.com/articles/', icon: '👤' },
    { title: 'SEO Guide', url: 'https://developers.google.com/search/docs/fundamentals/seo-starter-guide', icon: '🔍' },
    { title: 'Web Accessibility', url: 'https://www.w3.org/WAI/fundamentals/accessibility-intro/', icon: '♿' }
  ],
  8: [
    { title: 'MVC Explained', url: 'https://developer.mozilla.org/en-US/docs/Glossary/MVC', icon: '📖' },
    { title: 'Design Patterns', url: 'https://refactoring.guru/design-patterns', icon: '🧩' },
    { title: 'Using ARIA', url: 'https://www.w3.org/TR/using-aria/', icon: '♿' }
  ],
  9: [
    { title: 'MDN Web Security', url: 'https://developer.mozilla.org/en-US/docs/Web/Security', icon: '📖' },
    { title: 'OWASP Top 10', url: 'https://owasp.org/www-project-top-ten/', icon: '🔟' },
    { title: 'Web Security Academy', url: 'https://portswigger.net/web-security', icon: '🎓' }
  ],
};

/** What to study when a whole realm went badly. */
export const STUDY_TIPS: Record<RealmId, string> = {
  1: 'Review HTML5 semantic elements like <header>, <nav>, <article>, and <section>. Practice proper document structure.',
  2: 'Focus on CSS selectors, specificity, and the cascade. Practice with flexbox and common styling properties.',
  3: 'Study the box model: margin, border, padding, and content. Understand how display properties affect layout.',
  4: 'Practice Tailwind utility classes. Focus on responsive prefixes (sm:, md:, lg:) and common spacing/sizing utilities.',
  5: 'Review media queries, viewport units, and mobile-first design. Practice making layouts adapt to different screen sizes.',
  6: 'Practice DOM manipulation methods like querySelector, addEventListener, and innerHTML. Study event handling.',
  7: 'Review UX principles like accessibility, usability, and SEO best practices like meta tags and semantic markup.',
  8: 'Review how an app is split into layers, and what the server must check for itself. Practice naming the problem each design pattern solves.',
  9: 'Review how SQL injection, XSS, CSRF, IDOR and race conditions work. Practice naming the main defence for each one.',
};

export function topicTags(q: Question): string[] {
  const text = q.question.toLowerCase();
  const sub = SUB_TOPICS[q.realm].find((tag) => text.includes(tag.toLowerCase().split(' ')[0]));
  return [REALMS[q.realm].topic, TYPE_TAGS[q.type], ...(sub ? [sub] : [])];
}

export const proTip = (q: Question): string => TIPS[q.realm][q.id % TIPS[q.realm].length];

export const learningLinks = (q: Question): LearningLink[] => LINKS[q.realm];

/** Why this kind of question goes wrong, or null when there was no wrong answer. */
export function commonMistake({ question: q, outcome, given }: ReviewAnswer): string | null {
  if (outcome !== 'wrong' && outcome !== 'partial') return null;
  switch (q.type) {
    case 'mcq':
    case 'truefalse':
    case 'outputpredict':
      if (!given) return null;
      return `You selected "${given}" but the correct answer was "${q.correct_answer}". This is a common point of confusion. Review the explanation above to understand why.`;
    case 'code':
    case 'multiblanks':
      return 'Code completion questions test your knowledge of specific syntax and method names. Make sure to review the exact spelling and format required.';
    case 'spoterror': {
      const lines = q.correct_answer.split(',').map((line) => line.trim());
      const where = lines.length > 1 ? `The errors were on lines ${lines.join(', ')}.` : `The error was on line ${lines[0]}.`;
      return `When spotting errors, carefully read each line looking for syntax issues, missing attributes, or incorrect values. ${where}`;
    }
    case 'dragdrop':
      return 'For ordering questions, think about the logical sequence or dependency chain. Each step typically builds on the previous one.';
    case 'matching':
    case 'visualmatch':
      return null;
  }
}

/** The snippet with its blanks filled in, for questions that have blanks. */
export function filledCode(q: Question): string | null {
  if (!q.code_snippet || (q.type !== 'code' && q.type !== 'multiblanks')) return null;
  const answers = q.correct_answer.split(',').map((a) => a.trim());
  let next = 0;
  return q.code_snippet.replace(/_{3,}/g, () => answers[next++] ?? answers[0]);
}
