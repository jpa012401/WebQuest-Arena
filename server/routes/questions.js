// Question bank API
// Phase 1: Core Backend Setup - Question management routes
// Phase 2: Added comprehensive question format validation

const express = require('express');
const { questions } = require('../database/queries');
const {
  validateQuestion,
  validateQuestionBatch,
  VALID_TYPES,
  REALM_NAMES
} = require('../validation/questionValidator');

const router = express.Router();

// GET /api/questions - Get all questions (admin)
router.get('/', (req, res) => {
  try {
    const allQuestions = questions.getAll();
    const countByRealm = questions.getCountByRealm();

    res.json({
      success: true,
      total: allQuestions.length,
      countByRealm: countByRealm.map(r => ({
        ...r,
        name: REALM_NAMES[r.realm]
      })),
      questions: allQuestions
    });
  } catch (error) {
    console.error('Error getting questions:', error);
    res.status(500).json({ error: 'Failed to get questions' });
  }
});

// GET /api/questions/realm/:id - Get questions for a specific realm
router.get('/realm/:id', (req, res) => {
  try {
    const realmId = parseInt(req.params.id);

    if (isNaN(realmId) || realmId < 1 || realmId > 7) {
      return res.status(400).json({ error: 'Invalid realm ID. Must be between 1 and 7.' });
    }

    const realmQuestions = questions.getByRealm(realmId);

    res.json({
      success: true,
      realm: {
        id: realmId,
        name: REALM_NAMES[realmId]
      },
      total: realmQuestions.length,
      questions: realmQuestions
    });
  } catch (error) {
    console.error('Error getting realm questions:', error);
    res.status(500).json({ error: 'Failed to get realm questions' });
  }
});

// GET /api/questions/export - Export all questions (JSON or CSV)
// Must be before /:id route to avoid being caught by the param matcher
router.get('/export', (req, res) => {
  try {
    const format = req.query.format || 'json';
    const realm = req.query.realm ? parseInt(req.query.realm) : null;

    let questionsToExport;
    if (realm && realm >= 1 && realm <= 7) {
      questionsToExport = questions.getByRealm(realm);
    } else {
      questionsToExport = questions.getAll();
    }

    if (format === 'csv') {
      // Generate CSV
      const csvHeaders = [
        'id', 'realm', 'realm_name', 'type', 'difficulty', 'question',
        'options', 'correct_answer', 'explanation', 'code_snippet',
        'xp_value', 'time_limit', 'is_preset'
      ];

      const escapeCSV = (value) => {
        if (value === null || value === undefined) return '';
        const str = String(value);
        if (str.includes(',') || str.includes('"') || str.includes('\n')) {
          return `"${str.replace(/"/g, '""')}"`;
        }
        return str;
      };

      const csvRows = [csvHeaders.join(',')];
      for (const q of questionsToExport) {
        const row = [
          q.id,
          q.realm,
          REALM_NAMES[q.realm],
          q.type,
          q.difficulty,
          escapeCSV(q.question),
          escapeCSV(JSON.stringify(q.options)),
          escapeCSV(q.correct_answer),
          escapeCSV(q.explanation),
          escapeCSV(q.code_snippet),
          q.xp_value,
          q.time_limit,
          q.is_preset ? 1 : 0
        ];
        csvRows.push(row.join(','));
      }

      const csv = csvRows.join('\n');
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', `attachment; filename=questions${realm ? `_realm${realm}` : ''}.csv`);
      return res.send(csv);
    }

    // Default: JSON format
    const exportData = {
      exportedAt: new Date().toISOString(),
      total: questionsToExport.length,
      realm: realm ? { id: realm, name: REALM_NAMES[realm] } : null,
      questions: questionsToExport.map(q => ({
        realm: q.realm,
        type: q.type,
        difficulty: q.difficulty,
        question: q.question,
        options: q.options,
        correct_answer: q.correct_answer,
        explanation: q.explanation,
        code_snippet: q.code_snippet,
        xp_value: q.xp_value,
        time_limit: q.time_limit
      }))
    };

    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', `attachment; filename=questions${realm ? `_realm${realm}` : ''}.json`);
    res.json(exportData);
  } catch (error) {
    console.error('Error exporting questions:', error);
    res.status(500).json({ error: 'Failed to export questions' });
  }
});

// GET /api/questions/:id - Get a single question by ID
router.get('/:id', (req, res) => {
  try {
    const questionId = parseInt(req.params.id);

    if (isNaN(questionId)) {
      return res.status(400).json({ error: 'Invalid question ID' });
    }

    const question = questions.getById(questionId);

    if (!question) {
      return res.status(404).json({ error: 'Question not found' });
    }

    res.json({
      success: true,
      question: {
        ...question,
        realmName: REALM_NAMES[question.realm]
      }
    });
  } catch (error) {
    console.error('Error getting question:', error);
    res.status(500).json({ error: 'Failed to get question' });
  }
});

// POST /api/questions - Add a new question (admin)
router.post('/', (req, res) => {
  try {
    const {
      realm,
      type,
      difficulty,
      question,
      options,
      correct_answer,
      explanation,
      code_snippet,
      xp_value,
      time_limit,
      left_items,
      right_items
    } = req.body;

    // Comprehensive validation using validator module
    const validation = validateQuestion(req.body, { isUpdate: false });

    if (!validation.valid) {
      return res.status(400).json({
        error: 'Validation failed',
        errors: validation.errors,
        warnings: validation.warnings
      });
    }

    // Create the question
    const newQuestion = questions.create({
      realm,
      type,
      difficulty: difficulty || 1,
      question: question.trim(),
      options,
      correct_answer,
      explanation,
      code_snippet,
      xp_value: xp_value || 10,
      time_limit: time_limit || 30,
      is_preset: false,
      left_items,
      right_items
    });

    const response = {
      success: true,
      question: {
        ...newQuestion,
        realmName: REALM_NAMES[newQuestion.realm]
      }
    };

    // Include warnings if any
    if (validation.warnings.length > 0) {
      response.warnings = validation.warnings;
    }

    res.status(201).json(response);
  } catch (error) {
    console.error('Error creating question:', error);
    res.status(500).json({ error: 'Failed to create question' });
  }
});

// PUT /api/questions/:id - Edit a question (admin)
router.put('/:id', (req, res) => {
  try {
    const questionId = parseInt(req.params.id);

    if (isNaN(questionId)) {
      return res.status(400).json({ error: 'Invalid question ID' });
    }

    const existingQuestion = questions.getById(questionId);
    if (!existingQuestion) {
      return res.status(404).json({ error: 'Question not found' });
    }

    const {
      realm,
      type,
      difficulty,
      question,
      options,
      correct_answer,
      explanation,
      code_snippet,
      xp_value,
      time_limit,
      left_items,
      right_items
    } = req.body;

    // For updates, merge with existing question to validate the final state
    const mergedQuestion = {
      ...existingQuestion,
      ...(realm !== undefined && { realm }),
      ...(type !== undefined && { type }),
      ...(difficulty !== undefined && { difficulty }),
      ...(question !== undefined && { question }),
      ...(options !== undefined && { options }),
      ...(correct_answer !== undefined && { correct_answer }),
      ...(explanation !== undefined && { explanation }),
      ...(code_snippet !== undefined && { code_snippet }),
      ...(xp_value !== undefined && { xp_value }),
      ...(time_limit !== undefined && { time_limit }),
      ...(left_items !== undefined && { left_items }),
      ...(right_items !== undefined && { right_items })
    };

    // Validate the merged question (full validation since we have complete data)
    const validation = validateQuestion(mergedQuestion, { isUpdate: false });

    if (!validation.valid) {
      return res.status(400).json({
        error: 'Validation failed',
        errors: validation.errors,
        warnings: validation.warnings
      });
    }

    const updatedQuestion = questions.update(questionId, {
      realm,
      type,
      difficulty,
      question: question?.trim(),
      options,
      correct_answer,
      explanation,
      code_snippet,
      xp_value,
      time_limit,
      left_items,
      right_items
    });

    const response = {
      success: true,
      question: {
        ...updatedQuestion,
        realmName: REALM_NAMES[updatedQuestion.realm]
      }
    };

    // Include warnings if any
    if (validation.warnings.length > 0) {
      response.warnings = validation.warnings;
    }

    res.json(response);
  } catch (error) {
    console.error('Error updating question:', error);
    res.status(500).json({ error: 'Failed to update question' });
  }
});

// DELETE /api/questions/:id - Delete a question (admin)
router.delete('/:id', (req, res) => {
  try {
    const questionId = parseInt(req.params.id);

    if (isNaN(questionId)) {
      return res.status(400).json({ error: 'Invalid question ID' });
    }

    const existingQuestion = questions.getById(questionId);
    if (!existingQuestion) {
      return res.status(404).json({ error: 'Question not found' });
    }

    questions.delete(questionId);

    res.json({
      success: true,
      message: 'Question deleted successfully'
    });
  } catch (error) {
    console.error('Error deleting question:', error);
    res.status(500).json({ error: 'Failed to delete question' });
  }
});

// POST /api/questions/import - Bulk import questions
router.post('/import', (req, res) => {
  try {
    const { questions: importQuestions, skipInvalid = false } = req.body;

    if (!Array.isArray(importQuestions) || importQuestions.length === 0) {
      return res.status(400).json({ error: 'Questions array is required' });
    }

    // Batch validation first
    const batchValidation = validateQuestionBatch(importQuestions);

    // If not skipping invalid and there are errors, return validation results
    if (!skipInvalid && !batchValidation.valid) {
      return res.status(400).json({
        error: 'Validation failed',
        validCount: batchValidation.validCount,
        invalidCount: batchValidation.invalidCount,
        totalErrors: batchValidation.totalErrors,
        totalWarnings: batchValidation.totalWarnings,
        results: batchValidation.results.filter(r => !r.valid).slice(0, 20) // Show first 20 invalid
      });
    }

    const results = {
      imported: 0,
      skipped: 0,
      errors: [],
      warnings: []
    };

    for (let i = 0; i < importQuestions.length; i++) {
      const q = importQuestions[i];
      const validationResult = batchValidation.results[i];

      // Skip invalid questions if skipInvalid is true
      if (!validationResult.valid) {
        if (skipInvalid) {
          results.skipped++;
          results.errors.push({
            index: i,
            question: q.question?.substring(0, 50) || 'Unknown',
            errors: validationResult.errors
          });
          continue;
        }
      }

      try {
        questions.create({
          realm: q.realm,
          type: q.type,
          difficulty: q.difficulty || 1,
          question: q.question.trim(),
          options: q.options,
          correct_answer: q.correct_answer,
          explanation: q.explanation,
          code_snippet: q.code_snippet,
          xp_value: q.xp_value || 10,
          time_limit: q.time_limit || 30,
          is_preset: false
        });

        results.imported++;

        // Collect warnings
        if (validationResult.warnings.length > 0) {
          results.warnings.push({
            index: i,
            question: q.question?.substring(0, 50),
            warnings: validationResult.warnings
          });
        }
      } catch (err) {
        results.skipped++;
        results.errors.push({
          index: i,
          question: q.question?.substring(0, 50) || 'Unknown',
          errors: [err.message]
        });
      }
    }

    const statusCode = results.skipped > 0 ? 207 : 201;

    res.status(statusCode).json({
      success: true,
      imported: results.imported,
      skipped: results.skipped,
      total: importQuestions.length,
      errors: results.errors.slice(0, 20), // Limit errors in response
      warnings: results.warnings.slice(0, 20) // Limit warnings in response
    });
  } catch (error) {
    console.error('Error importing questions:', error);
    res.status(500).json({ error: 'Failed to import questions' });
  }
});

// GET /api/questions/stats/summary - Get question statistics
router.get('/stats/summary', (req, res) => {
  try {
    const allQuestions = questions.getAll();
    const countByRealm = questions.getCountByRealm();

    // Count by type
    const countByType = {};
    for (const type of VALID_TYPES) {
      countByType[type] = allQuestions.filter(q => q.type === type).length;
    }

    // Count by difficulty
    const countByDifficulty = {
      1: allQuestions.filter(q => q.difficulty === 1).length,
      2: allQuestions.filter(q => q.difficulty === 2).length,
      3: allQuestions.filter(q => q.difficulty === 3).length
    };

    res.json({
      success: true,
      stats: {
        total: allQuestions.length,
        byRealm: countByRealm.map(r => ({
          realm: r.realm,
          name: REALM_NAMES[r.realm],
          count: r.count
        })),
        byType: countByType,
        byDifficulty: countByDifficulty
      }
    });
  } catch (error) {
    console.error('Error getting question stats:', error);
    res.status(500).json({ error: 'Failed to get question stats' });
  }
});

// POST /api/questions/validate - Validate question(s) without saving
router.post('/validate', (req, res) => {
  try {
    const { question, questions: questionsBatch } = req.body;

    // Single question validation
    if (question) {
      const validation = validateQuestion(question, { isUpdate: false });
      return res.json({
        success: true,
        valid: validation.valid,
        errors: validation.errors,
        warnings: validation.warnings
      });
    }

    // Batch validation
    if (questionsBatch) {
      const batchValidation = validateQuestionBatch(questionsBatch);
      return res.json({
        success: true,
        valid: batchValidation.valid,
        validCount: batchValidation.validCount,
        invalidCount: batchValidation.invalidCount,
        totalErrors: batchValidation.totalErrors,
        totalWarnings: batchValidation.totalWarnings,
        results: batchValidation.results
      });
    }

    return res.status(400).json({
      error: 'Provide either "question" for single validation or "questions" array for batch validation'
    });
  } catch (error) {
    console.error('Error validating questions:', error);
    res.status(500).json({ error: 'Failed to validate questions' });
  }
});

module.exports = router;
