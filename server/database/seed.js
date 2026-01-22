// Question bank seed script
// Phase 1: Core Backend Setup - Seed preset questions

const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');

const DB_PATH = path.join(__dirname, 'webquest.db');
const QUESTIONS_PATH = path.join(__dirname, '../data/questions.json');

function seedQuestions() {
  // Check if database exists
  if (!fs.existsSync(DB_PATH)) {
    console.error('Database not found. Run "npm run db:init" first.');
    process.exit(1);
  }

  // Check if questions file exists
  if (!fs.existsSync(QUESTIONS_PATH)) {
    console.error('Questions file not found at:', QUESTIONS_PATH);
    process.exit(1);
  }

  const db = new Database(DB_PATH);
  db.pragma('foreign_keys = ON');

  // Load questions from JSON
  const questionsData = fs.readFileSync(QUESTIONS_PATH, 'utf-8');
  const questions = JSON.parse(questionsData);

  if (!Array.isArray(questions) || questions.length === 0) {
    console.error('No questions found in questions.json');
    db.close();
    process.exit(1);
  }

  // Prepare insert statement
  const insertQuestion = db.prepare(`
    INSERT INTO questions (
      realm, type, difficulty, question, options, correct_answer,
      explanation, code_snippet, xp_value, time_limit, is_preset,
      left_items, right_items, hint, hint_penalty, partial_credit, multi_select
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?)
  `);

  // Clear existing preset questions (keep custom ones)
  const deletePreset = db.prepare('DELETE FROM questions WHERE is_preset = 1');

  // Use transaction for atomicity
  const seedAll = db.transaction(() => {
    // Remove old preset questions
    const deleted = deletePreset.run();
    console.log(`Cleared ${deleted.changes} existing preset questions`);

    // Insert new questions
    let inserted = 0;
    const realmCounts = {};

    for (const q of questions) {
      // Validate required fields
      if (!q.realm || !q.type || !q.question || !q.correct_answer) {
        console.warn('Skipping invalid question:', q.question?.substring(0, 50));
        continue;
      }

      // Convert arrays to JSON strings if present
      const options = q.options ? JSON.stringify(q.options) : null;
      const leftItems = q.left_items ? JSON.stringify(q.left_items) : null;
      const rightItems = q.right_items ? JSON.stringify(q.right_items) : null;

      insertQuestion.run(
        q.realm,
        q.type,
        q.difficulty || 1,
        q.question,
        options,
        q.correct_answer,
        q.explanation || null,
        q.code_snippet || null,
        q.xp_value || 10,
        q.time_limit || 30,
        leftItems,
        rightItems,
        q.hint || null,
        q.hint_penalty || null,
        q.partial_credit ? 1 : 0,
        q.multi_select ? 1 : 0
      );

      inserted++;
      realmCounts[q.realm] = (realmCounts[q.realm] || 0) + 1;
    }

    return { inserted, realmCounts };
  });

  try {
    const result = seedAll();

    console.log('\n=== Question Bank Seeded Successfully ===');
    console.log(`Total questions inserted: ${result.inserted}`);
    console.log('\nQuestions per realm:');

    const realmNames = {
      1: 'Foundation Village (HTML5)',
      2: 'Style Sanctuary (CSS3)',
      3: 'Box Kingdom (Box Model & Layout)',
      4: 'Wind Temple (Tailwind CSS)',
      5: 'Responsive Realm (Responsiveness)',
      6: 'Script Citadel (JavaScript + DOM)',
      7: 'Experience Peak (UX & SEO)'
    };

    for (let realm = 1; realm <= 7; realm++) {
      const count = result.realmCounts[realm] || 0;
      console.log(`  Realm ${realm}: ${realmNames[realm]} - ${count} questions`);
    }

    // Verify question type distribution
    const typeCounts = db.prepare(`
      SELECT type, COUNT(*) as count FROM questions WHERE is_preset = 1 GROUP BY type
    `).all();

    console.log('\nQuestions by type:');
    for (const { type, count } of typeCounts) {
      const percentage = ((count / result.inserted) * 100).toFixed(1);
      console.log(`  ${type}: ${count} (${percentage}%)`);
    }

  } catch (error) {
    console.error('Error seeding questions:', error.message);
    process.exit(1);
  } finally {
    db.close();
  }
}

// Run if called directly
if (require.main === module) {
  seedQuestions();
}

module.exports = { seedQuestions };
