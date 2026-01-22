// Question format validation module
// Phase 2: Question Bank - Task 4: Add validation for question formats

const VALID_TYPES = ['mcq', 'truefalse', 'code', 'dragdrop', 'spoterror', 'outputpredict', 'matching', 'multiblanks', 'visualmatch'];
const VALID_REALMS = [1, 2, 3, 4, 5, 6, 7];
const VALID_DIFFICULTIES = [1, 2, 3, 4];

const REALM_NAMES = {
  1: 'Foundation Village (HTML5)',
  2: 'Style Sanctuary (CSS3)',
  3: 'Box Kingdom (Box Model)',
  4: 'Wind Temple (Tailwind)',
  5: 'Responsive Realm',
  6: 'Script Citadel (JavaScript)',
  7: 'Experience Peak (UX/SEO)'
};

/**
 * Validation result object
 * @typedef {Object} ValidationResult
 * @property {boolean} valid - Whether the question is valid
 * @property {string[]} errors - Array of error messages
 * @property {string[]} warnings - Array of warning messages
 */

/**
 * Validate a question object
 * @param {Object} question - The question to validate
 * @param {Object} options - Validation options
 * @param {boolean} options.isUpdate - Whether this is an update (partial validation)
 * @returns {ValidationResult}
 */
function validateQuestion(question, options = {}) {
  const errors = [];
  const warnings = [];
  const { isUpdate = false } = options;

  // For updates, only validate provided fields
  // For creates, all required fields must be present

  // Realm validation
  if (question.realm !== undefined) {
    if (!Number.isInteger(question.realm)) {
      errors.push('Realm must be an integer');
    } else if (!VALID_REALMS.includes(question.realm)) {
      errors.push(`Realm must be between 1 and 7. Got: ${question.realm}`);
    }
  } else if (!isUpdate) {
    errors.push('Realm is required');
  }

  // Type validation
  if (question.type !== undefined) {
    if (typeof question.type !== 'string') {
      errors.push('Type must be a string');
    } else if (!VALID_TYPES.includes(question.type)) {
      errors.push(`Type must be one of: ${VALID_TYPES.join(', ')}. Got: ${question.type}`);
    }
  } else if (!isUpdate) {
    errors.push('Type is required');
  }

  // Difficulty validation
  if (question.difficulty !== undefined) {
    if (!Number.isInteger(question.difficulty)) {
      errors.push('Difficulty must be an integer');
    } else if (!VALID_DIFFICULTIES.includes(question.difficulty)) {
      errors.push(`Difficulty must be 1, 2, or 3. Got: ${question.difficulty}`);
    }
  }

  // Question text validation
  if (question.question !== undefined) {
    if (typeof question.question !== 'string') {
      errors.push('Question must be a string');
    } else {
      const trimmed = question.question.trim();
      if (trimmed.length === 0) {
        errors.push('Question text cannot be empty');
      } else if (trimmed.length < 10) {
        warnings.push('Question text is very short (less than 10 characters)');
      } else if (trimmed.length > 1000) {
        errors.push('Question text exceeds maximum length of 1000 characters');
      }
    }
  } else if (!isUpdate) {
    errors.push('Question text is required');
  }

  // Correct answer validation
  if (question.correct_answer !== undefined) {
    if (typeof question.correct_answer !== 'string') {
      errors.push('Correct answer must be a string');
    } else if (question.correct_answer.trim().length === 0) {
      errors.push('Correct answer cannot be empty');
    }
  } else if (!isUpdate) {
    errors.push('Correct answer is required');
  }

  // XP value validation
  if (question.xp_value !== undefined) {
    if (!Number.isInteger(question.xp_value)) {
      errors.push('XP value must be an integer');
    } else if (question.xp_value < 1 || question.xp_value > 100) {
      errors.push('XP value must be between 1 and 100');
    }
  }

  // Time limit validation
  if (question.time_limit !== undefined) {
    if (!Number.isInteger(question.time_limit)) {
      errors.push('Time limit must be an integer');
    } else if (question.time_limit < 5 || question.time_limit > 300) {
      errors.push('Time limit must be between 5 and 300 seconds');
    }
  }

  // Explanation validation
  if (question.explanation !== undefined && question.explanation !== null) {
    if (typeof question.explanation !== 'string') {
      errors.push('Explanation must be a string');
    } else if (question.explanation.length > 2000) {
      errors.push('Explanation exceeds maximum length of 2000 characters');
    }
  }

  // Code snippet validation
  if (question.code_snippet !== undefined && question.code_snippet !== null) {
    if (typeof question.code_snippet !== 'string') {
      errors.push('Code snippet must be a string');
    } else if (question.code_snippet.length > 5000) {
      errors.push('Code snippet exceeds maximum length of 5000 characters');
    }
  }

  // Hint validation
  if (question.hint !== undefined && question.hint !== null) {
    if (typeof question.hint !== 'string') {
      errors.push('Hint must be a string');
    } else if (question.hint.length > 500) {
      errors.push('Hint exceeds maximum length of 500 characters');
    }
  }

  // Hint penalty validation
  if (question.hint_penalty !== undefined) {
    if (!Number.isInteger(question.hint_penalty)) {
      errors.push('Hint penalty must be an integer');
    } else if (question.hint_penalty < 0 || question.hint_penalty > 100) {
      errors.push('Hint penalty must be between 0 and 100 (percentage)');
    }
  }

  // Partial credit validation
  if (question.partial_credit !== undefined) {
    if (typeof question.partial_credit !== 'boolean' && question.partial_credit !== 0 && question.partial_credit !== 1) {
      errors.push('Partial credit must be a boolean');
    }
  }

  // Multi-select validation
  if (question.multi_select !== undefined) {
    if (typeof question.multi_select !== 'boolean' && question.multi_select !== 0 && question.multi_select !== 1) {
      errors.push('Multi-select must be a boolean');
    }
  }

  // Left items validation (for matching type)
  if (question.left_items !== undefined && question.left_items !== null) {
    if (!Array.isArray(question.left_items)) {
      errors.push('Left items must be an array');
    } else {
      const invalidItems = question.left_items.filter(
        item => typeof item !== 'string' || item.trim().length === 0
      );
      if (invalidItems.length > 0) {
        errors.push('All left items must be non-empty strings');
      }
    }
  }

  // Right items validation (for matching type)
  if (question.right_items !== undefined && question.right_items !== null) {
    if (!Array.isArray(question.right_items)) {
      errors.push('Right items must be an array');
    } else {
      const invalidItems = question.right_items.filter(
        item => typeof item !== 'string' || item.trim().length === 0
      );
      if (invalidItems.length > 0) {
        errors.push('All right items must be non-empty strings');
      }
    }
  }

  // Type-specific validation
  const typeToValidate = question.type;
  if (typeToValidate && VALID_TYPES.includes(typeToValidate)) {
    const typeValidation = validateByType(question, isUpdate);
    errors.push(...typeValidation.errors);
    warnings.push(...typeValidation.warnings);
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings
  };
}

/**
 * Type-specific validation rules
 * @param {Object} question - The question to validate
 * @param {boolean} isUpdate - Whether this is an update
 * @returns {ValidationResult}
 */
function validateByType(question, isUpdate) {
  const errors = [];
  const warnings = [];

  switch (question.type) {
    case 'mcq':
      validateMCQ(question, errors, warnings, isUpdate);
      break;
    case 'truefalse':
      validateTrueFalse(question, errors, warnings, isUpdate);
      break;
    case 'code':
      validateCode(question, errors, warnings, isUpdate);
      break;
    case 'dragdrop':
      validateDragDrop(question, errors, warnings, isUpdate);
      break;
    case 'spoterror':
      validateSpotError(question, errors, warnings, isUpdate);
      break;
    case 'outputpredict':
      validateOutputPredict(question, errors, warnings, isUpdate);
      break;
    case 'matching':
      validateMatching(question, errors, warnings, isUpdate);
      break;
    case 'multiblanks':
      validateMultiBlanks(question, errors, warnings, isUpdate);
      break;
    case 'visualmatch':
      validateVisualMatch(question, errors, warnings, isUpdate);
      break;
  }

  return { errors, warnings };
}

/**
 * Validate MCQ question format
 */
function validateMCQ(question, errors, warnings, isUpdate) {
  // Options are required for MCQ
  if (question.options !== undefined) {
    if (!Array.isArray(question.options)) {
      errors.push('MCQ options must be an array');
      return;
    }

    if (question.options.length < 2) {
      errors.push('MCQ must have at least 2 options');
    } else if (question.options.length > 6) {
      errors.push('MCQ cannot have more than 6 options');
    }

    // Check all options are non-empty strings
    const invalidOptions = question.options.filter(
      opt => typeof opt !== 'string' || opt.trim().length === 0
    );
    if (invalidOptions.length > 0) {
      errors.push('All MCQ options must be non-empty strings');
    }

    // Check for duplicate options
    const uniqueOptions = new Set(question.options.map(o => o.toLowerCase().trim()));
    if (uniqueOptions.size !== question.options.length) {
      errors.push('MCQ options must be unique');
    }

    // Verify correct_answer is one of the options
    if (question.correct_answer && question.options.length > 0) {
      const normalizedOptions = question.options.map(o => o.trim());
      const normalizedAnswer = question.correct_answer.trim();
      if (!normalizedOptions.includes(normalizedAnswer)) {
        errors.push('Correct answer must be one of the provided options');
      }
    }
  } else if (!isUpdate) {
    errors.push('MCQ questions require options');
  }
}

/**
 * Validate True/False question format
 */
function validateTrueFalse(question, errors, warnings, isUpdate) {
  // True/False should have exactly 2 options
  if (question.options !== undefined) {
    if (!Array.isArray(question.options)) {
      errors.push('True/False options must be an array');
      return;
    }

    if (question.options.length !== 2) {
      errors.push('True/False questions must have exactly 2 options');
    }

    // Options should be "True" and "False" (case-insensitive)
    const normalizedOptions = question.options.map(o => o.toLowerCase().trim());
    const validTFOptions = ['true', 'false'];
    const hasValidOptions = validTFOptions.every(vo => normalizedOptions.includes(vo));

    if (!hasValidOptions) {
      warnings.push('True/False options should be "True" and "False"');
    }
  } else if (!isUpdate) {
    errors.push('True/False questions require options');
  }

  // Verify correct answer is True or False
  if (question.correct_answer !== undefined) {
    const answer = question.correct_answer.toLowerCase().trim();
    if (answer !== 'true' && answer !== 'false') {
      errors.push('True/False correct answer must be "True" or "False"');
    }
  }
}

/**
 * Validate Code completion question format
 */
function validateCode(question, errors, warnings, isUpdate) {
  // Code questions should have a code_snippet
  if (question.code_snippet !== undefined) {
    if (typeof question.code_snippet !== 'string') {
      errors.push('Code snippet must be a string');
      return;
    }

    if (question.code_snippet.trim().length === 0) {
      errors.push('Code questions require a non-empty code snippet');
    }

    // Check for placeholder blanks (______)
    const blankPattern = /_{3,}/g;
    const blanks = question.code_snippet.match(blankPattern);

    if (!blanks || blanks.length === 0) {
      warnings.push('Code snippet should contain blank(s) using underscores (______) for fill-in sections');
    }

    // If there are multiple blanks, check if correct_answer has multiple parts
    if (blanks && blanks.length > 1 && question.correct_answer) {
      const answerParts = question.correct_answer.split(',').map(a => a.trim());
      if (answerParts.length !== blanks.length) {
        warnings.push(`Code snippet has ${blanks.length} blanks but correct answer has ${answerParts.length} parts (comma-separated)`);
      }
    }
  } else if (!isUpdate) {
    errors.push('Code questions require a code_snippet');
  }

  // Code questions should not require options
  if (question.options !== undefined && Array.isArray(question.options) && question.options.length > 0) {
    warnings.push('Code completion questions typically do not need options');
  }
}

/**
 * Validate Drag and Drop question format
 */
function validateDragDrop(question, errors, warnings, isUpdate) {
  // Drag-drop requires options (items to arrange/match)
  if (question.options !== undefined) {
    if (!Array.isArray(question.options)) {
      errors.push('Drag-drop options must be an array');
      return;
    }

    if (question.options.length < 2) {
      errors.push('Drag-drop must have at least 2 options');
    } else if (question.options.length > 10) {
      errors.push('Drag-drop cannot have more than 10 options');
    }

    // Check all options are non-empty strings
    const invalidOptions = question.options.filter(
      opt => typeof opt !== 'string' || opt.trim().length === 0
    );
    if (invalidOptions.length > 0) {
      errors.push('All drag-drop options must be non-empty strings');
    }
  } else if (!isUpdate) {
    errors.push('Drag-drop questions require options');
  }

  // Correct answer should be comma-separated list matching options
  if (question.correct_answer && question.options && Array.isArray(question.options)) {
    const answerParts = question.correct_answer.split(',').map(a => a.trim());

    // Check that all answer parts are valid options
    for (const part of answerParts) {
      if (!question.options.includes(part)) {
        warnings.push(`Correct answer contains "${part}" which is not in the options`);
        break;
      }
    }

    // For ordering questions, answer should include all options
    if (answerParts.length !== question.options.length) {
      warnings.push('For ordering questions, correct answer should include all options in the correct order');
    }
  }
}

/**
 * Validate Spot the Error question format
 * Supports both single error (default) and multi-select (multiple errors)
 */
function validateSpotError(question, errors, warnings, isUpdate) {
  // Spot-error requires a code_snippet
  let lineCount = 0;
  if (question.code_snippet !== undefined) {
    if (typeof question.code_snippet !== 'string') {
      errors.push('Code snippet must be a string');
      return;
    }

    if (question.code_snippet.trim().length === 0) {
      errors.push('Spot-error questions require a non-empty code snippet');
    }

    // Count the lines for correct_answer validation
    const lines = question.code_snippet.split('\n');
    lineCount = lines.length;
  } else if (!isUpdate) {
    errors.push('Spot-error questions require a code_snippet');
  }

  // Spot-error typically does not need options
  if (question.options !== undefined && Array.isArray(question.options) && question.options.length > 0) {
    warnings.push('Spot-error questions typically do not need options');
  }

  // Check if multi-select mode (multiple error lines)
  const isMultiSelect = question.multi_select === true || question.multi_select === 1;

  // Correct answer should be valid line number(s)
  if (question.correct_answer !== undefined) {
    if (isMultiSelect) {
      // Multi-select: comma-separated line numbers
      const lineParts = String(question.correct_answer).split(',').map(p => p.trim());

      if (lineParts.length < 2) {
        warnings.push('Multi-select spot-error should have at least 2 error lines');
      }

      for (const part of lineParts) {
        const lineNum = parseInt(part, 10);
        if (isNaN(lineNum)) {
          errors.push(`Spot-error correct answer "${part}" is not a valid line number`);
          break;
        } else if (lineNum < 1) {
          errors.push('Spot-error line numbers must be at least 1');
          break;
        } else if (lineCount > 0 && lineNum > lineCount) {
          errors.push(`Spot-error line number (${lineNum}) exceeds code snippet line count (${lineCount})`);
          break;
        }
      }

      // Check for duplicate line numbers
      const uniqueLines = new Set(lineParts);
      if (uniqueLines.size !== lineParts.length) {
        errors.push('Multi-select spot-error has duplicate line numbers');
      }
    } else {
      // Single-select: single line number
      const lineNum = parseInt(question.correct_answer, 10);
      if (isNaN(lineNum)) {
        errors.push('Spot-error correct answer must be a line number (integer)');
      } else if (lineNum < 1) {
        errors.push('Spot-error line number must be at least 1');
      } else if (lineCount > 0 && lineNum > lineCount) {
        errors.push(`Spot-error line number (${lineNum}) exceeds code snippet line count (${lineCount})`);
      }
    }
  }

  // Multi-select spot-error supports partial credit
  if (isMultiSelect && question.partial_credit === undefined && !isUpdate) {
    warnings.push('Consider enabling partial_credit for multi-select spot-error questions');
  }
}

/**
 * Validate Output Prediction question format
 * Player predicts console output from code snippet
 */
function validateOutputPredict(question, errors, warnings, isUpdate) {
  // Output prediction requires a code_snippet
  if (question.code_snippet !== undefined) {
    if (typeof question.code_snippet !== 'string') {
      errors.push('Code snippet must be a string');
      return;
    }

    if (question.code_snippet.trim().length === 0) {
      errors.push('Output prediction questions require a non-empty code snippet');
    }
  } else if (!isUpdate) {
    errors.push('Output prediction questions require a code_snippet');
  }

  // Options are required (possible outputs to choose from)
  if (question.options !== undefined) {
    if (!Array.isArray(question.options)) {
      errors.push('Output prediction options must be an array');
      return;
    }

    if (question.options.length < 2) {
      errors.push('Output prediction must have at least 2 options');
    } else if (question.options.length > 6) {
      errors.push('Output prediction cannot have more than 6 options');
    }

    // Check all options are non-empty strings
    const invalidOptions = question.options.filter(
      opt => typeof opt !== 'string' || opt.trim().length === 0
    );
    if (invalidOptions.length > 0) {
      errors.push('All output prediction options must be non-empty strings');
    }

    // Verify correct_answer is one of the options
    if (question.correct_answer && question.options.length > 0) {
      const normalizedOptions = question.options.map(o => o.trim());
      const normalizedAnswer = question.correct_answer.trim();
      if (!normalizedOptions.includes(normalizedAnswer)) {
        errors.push('Correct answer must be one of the provided options');
      }
    }
  } else if (!isUpdate) {
    errors.push('Output prediction questions require options');
  }
}

/**
 * Validate Matching Pairs question format
 * Player matches left items to right items
 */
function validateMatching(question, errors, warnings, isUpdate) {
  // Matching requires left_items and right_items
  if (question.left_items !== undefined) {
    if (!Array.isArray(question.left_items)) {
      errors.push('Left items must be an array');
    } else {
      if (question.left_items.length < 2) {
        errors.push('Matching must have at least 2 left items');
      } else if (question.left_items.length > 8) {
        errors.push('Matching cannot have more than 8 left items');
      }

      const invalidItems = question.left_items.filter(
        item => typeof item !== 'string' || item.trim().length === 0
      );
      if (invalidItems.length > 0) {
        errors.push('All left items must be non-empty strings');
      }
    }
  } else if (!isUpdate) {
    errors.push('Matching questions require left_items');
  }

  if (question.right_items !== undefined) {
    if (!Array.isArray(question.right_items)) {
      errors.push('Right items must be an array');
    } else {
      if (question.right_items.length < 2) {
        errors.push('Matching must have at least 2 right items');
      } else if (question.right_items.length > 8) {
        errors.push('Matching cannot have more than 8 right items');
      }

      const invalidItems = question.right_items.filter(
        item => typeof item !== 'string' || item.trim().length === 0
      );
      if (invalidItems.length > 0) {
        errors.push('All right items must be non-empty strings');
      }
    }
  } else if (!isUpdate) {
    errors.push('Matching questions require right_items');
  }

  // Validate that left and right have the same number of items
  if (question.left_items && question.right_items &&
      Array.isArray(question.left_items) && Array.isArray(question.right_items)) {
    if (question.left_items.length !== question.right_items.length) {
      errors.push('Matching questions must have equal number of left and right items');
    }
  }

  // Correct answer should be comma-separated right values in order of left items
  // e.g., if left_items = ["A", "B", "C"] and right_items = ["X", "Y", "Z"]
  // and A matches X, B matches Z, C matches Y, then correct_answer = "X,Z,Y"
  if (question.correct_answer !== undefined && question.right_items && Array.isArray(question.right_items)) {
    const answerParts = question.correct_answer.split(',').map(p => p.trim());

    // Check that answer has same number of parts as left items
    if (question.left_items && Array.isArray(question.left_items)) {
      if (answerParts.length !== question.left_items.length) {
        errors.push(`Matching answer must have ${question.left_items.length} parts (one for each left item), got ${answerParts.length}`);
      }
    }

    // Validate that each answer part is a valid right item
    for (const part of answerParts) {
      if (!question.right_items.includes(part)) {
        errors.push(`Matching answer "${part}" is not in right_items`);
        break; // Only report first error
      }
    }

    // Check for duplicate matches (same right item matched to multiple left items)
    const uniqueAnswers = new Set(answerParts);
    if (uniqueAnswers.size !== answerParts.length) {
      warnings.push('Some right items are matched to multiple left items');
    }
  }
}

/**
 * Validate Multi-Blanks question format
 * Player fills in multiple blanks in code
 */
function validateMultiBlanks(question, errors, warnings, isUpdate) {
  // Multi-blanks requires a code_snippet with multiple blanks
  if (question.code_snippet !== undefined) {
    if (typeof question.code_snippet !== 'string') {
      errors.push('Code snippet must be a string');
      return;
    }

    if (question.code_snippet.trim().length === 0) {
      errors.push('Multi-blanks questions require a non-empty code snippet');
    }

    // Check for placeholder blanks (______)
    const blankPattern = /_{3,}/g;
    const blanks = question.code_snippet.match(blankPattern);

    if (!blanks || blanks.length < 2) {
      errors.push('Multi-blanks questions must have at least 2 blanks (using ______)');
    }

    // Check if correct_answer has matching number of parts
    if (blanks && question.correct_answer) {
      const answerParts = question.correct_answer.split(',').map(a => a.trim());
      if (answerParts.length !== blanks.length) {
        errors.push(`Multi-blanks has ${blanks.length} blanks but correct answer has ${answerParts.length} parts`);
      }
    }
  } else if (!isUpdate) {
    errors.push('Multi-blanks questions require a code_snippet');
  }

  // Multi-blanks supports partial credit
  if (question.partial_credit === undefined && !isUpdate) {
    warnings.push('Consider enabling partial_credit for multi-blanks questions');
  }
}

/**
 * Validate Visual Match question format
 * Player matches CSS code to visual output
 */
function validateVisualMatch(question, errors, warnings, isUpdate) {
  // Visual match requires options (CSS code snippets)
  if (question.options !== undefined) {
    if (!Array.isArray(question.options)) {
      errors.push('Visual match options must be an array');
      return;
    }

    if (question.options.length < 2) {
      errors.push('Visual match must have at least 2 options');
    } else if (question.options.length > 4) {
      errors.push('Visual match cannot have more than 4 options');
    }

    // Check all options are non-empty strings (CSS code)
    const invalidOptions = question.options.filter(
      opt => typeof opt !== 'string' || opt.trim().length === 0
    );
    if (invalidOptions.length > 0) {
      errors.push('All visual match options must be non-empty CSS code strings');
    }

    // Verify correct_answer is one of the options
    if (question.correct_answer && question.options.length > 0) {
      const normalizedOptions = question.options.map(o => o.trim());
      const normalizedAnswer = question.correct_answer.trim();
      if (!normalizedOptions.includes(normalizedAnswer)) {
        errors.push('Correct answer must be one of the provided options');
      }
    }
  } else if (!isUpdate) {
    errors.push('Visual match questions require options');
  }

  // Visual match should have a description of what visual to achieve
  if (!question.question || question.question.trim().length === 0) {
    if (!isUpdate) {
      errors.push('Visual match questions require a description of the target visual');
    }
  }

  // Code snippet can be used for base HTML structure
  if (question.code_snippet !== undefined && question.code_snippet !== null) {
    if (typeof question.code_snippet !== 'string') {
      errors.push('Code snippet must be a string');
    }
  } else {
    warnings.push('Visual match questions typically include a base HTML code_snippet');
  }
}

/**
 * Validate an array of questions (for bulk import)
 * @param {Object[]} questions - Array of questions to validate
 * @returns {Object} Validation results with per-question details
 */
function validateQuestionBatch(questions) {
  if (!Array.isArray(questions)) {
    return {
      valid: false,
      totalErrors: 1,
      totalWarnings: 0,
      results: [],
      errors: ['Input must be an array of questions']
    };
  }

  if (questions.length === 0) {
    return {
      valid: false,
      totalErrors: 1,
      totalWarnings: 0,
      results: [],
      errors: ['Questions array cannot be empty']
    };
  }

  if (questions.length > 500) {
    return {
      valid: false,
      totalErrors: 1,
      totalWarnings: 0,
      results: [],
      errors: ['Cannot import more than 500 questions at once']
    };
  }

  const results = questions.map((question, index) => {
    const validation = validateQuestion(question);
    return {
      index,
      question: question.question?.substring(0, 50) || 'Unknown',
      ...validation
    };
  });

  const validCount = results.filter(r => r.valid).length;
  const totalErrors = results.reduce((sum, r) => sum + r.errors.length, 0);
  const totalWarnings = results.reduce((sum, r) => sum + r.warnings.length, 0);

  return {
    valid: totalErrors === 0,
    validCount,
    invalidCount: results.length - validCount,
    totalErrors,
    totalWarnings,
    results
  };
}

module.exports = {
  validateQuestion,
  validateQuestionBatch,
  VALID_TYPES,
  VALID_REALMS,
  VALID_DIFFICULTIES,
  REALM_NAMES
};
