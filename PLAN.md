# Challenge Types Improvement Plan for WebQuest Arena

## Overview

This plan outlines improvements to the challenge/question types in WebQuest Arena - a gamified web development assessment platform with 7 realms covering HTML, CSS, JavaScript, and UX/SEO topics.

**Current System:**
- 5 question types: MCQ, True/False, Code Completion, Drag & Drop, Spot Error
- XP system with speed bonuses and streak multipliers
- 13 achievement badges
- Real-time multiplayer via Socket.IO

---

## Improvements Organized by Category

### 1. New Question Types

| Type | Purpose | Best For |
|------|---------|----------|
| **Output Prediction** | Predict console output from code | JavaScript realm (6) |
| **Matching Pairs** | Connect related concepts | CSS properties, HTML tags |
| **Multi-Blanks** | Fill multiple blanks in code | Complex CSS/JS syntax |
| **Visual Match** | Match CSS code to visual output | CSS realms (2, 3) |
| **Live Preview** | Edit code and see real-time result | Advanced CSS/HTML |

### 2. Enhanced Existing Types

- **Drag & Drop**: Replace button-based reordering with actual HTML5 drag + touch support
- **Spot Error**: Support finding multiple errors with multi-select
- **Partial Credit**: Award partial XP for partially correct answers (drag-drop ordering, multi-blanks)

### 3. Accessibility & UX

- **Keyboard Navigation**: Number keys (1-4) and letter keys (A-D) for option selection
- **Screen Reader Support**: ARIA labels and roles for all interactive elements
- **Focus Indicators**: Clear visual focus states
- **Reduced Motion**: Respect `prefers-reduced-motion` preference

### 4. Gamification Enhancements

- **Combo System**: Multipliers for consecutive correct answers (up to 2.5x)
- **Hint System**: Optional hints with XP penalty
- **Power-Ups**: Time freeze, 50/50 elimination, skip question (cost XP to use)
- **New Badges**: Combo Master, Quick Draw, Sharp Shooter, etc.

---

## Implementation Plan

### Phase 1: Core Infrastructure (Foundation)

**1.1 Update Database Schema**
- File: `server/database/init.js`
- Add columns: `left_items`, `right_items`, `partial_credit`, `hint`, `hint_penalty`, `multi_select`
- Update type CHECK constraint to include new types

**1.2 Update Question Validator**
- File: `server/validation/questionValidator.js`
- Add new types to `VALID_TYPES` array
- Add validation functions for each new type

**1.3 Update Answer Validation**
- File: `server/sockets/gameSocket.js`
- Extend `checkAnswer()` for new types
- Add partial credit calculation logic

### Phase 2: New Question Types

**2.1 Output Prediction Type**
- Backend: Add validation and answer checking
- Frontend: Display code snippet with console-style output options

**2.2 Matching Pairs Type**
- Backend: Validate left/right items arrays, check pair matches
- Frontend: Two-column interactive matching interface

**2.3 Multi-Blanks Type**
- Backend: Parse comma-separated answers, support partial credit
- Frontend: Multiple input fields with tab navigation

**2.4 Visual Match Type**
- Backend: Standard MCQ-style validation
- Frontend: Live CSS preview for each option using Shadow DOM

### Phase 3: Enhanced Existing Types

**3.1 Improved Drag & Drop**
- File: `public/player/game.html`
- Implement HTML5 Drag and Drop API
- Add touch support for mobile devices
- Add keyboard arrow key support

**3.2 Multi-Select Spot Error**
- Support `multi_select: true` flag
- Allow selecting multiple line numbers
- Validate comma-separated answer

**3.3 Partial Credit System**
- Calculate percentage of correct items
- Award scaled XP (25-50% of base for partial)
- Show yellow "Partially Correct" feedback

### Phase 4: Accessibility

**4.1 Keyboard Navigation**
- Number keys 1-9 for option selection
- Letter keys A-F for MCQ options
- Enter to submit, Space/Enter for next
- Arrow keys for drag-drop reordering

**4.2 ARIA Support**
- Add `role="radiogroup"` to option containers
- Add `aria-checked`, `aria-label` to options
- Announce feedback to screen readers

**4.3 Visual Accessibility**
- High contrast mode support
- Reduced motion media query
- Enhanced focus indicators

### Phase 5: Gamification

**5.1 Combo System**
- Track consecutive correct answers
- Apply multipliers: 1x, 1.25x, 1.5x, 1.75x, 2x, 2.5x
- Show combo feedback animation

**5.2 Hint System**
- Add hint field to questions
- Auto-generate hints if not provided
- Apply XP penalty (default 25%)

**5.3 Power-Ups (Optional)**
- Time Freeze: Pause timer for 10s
- 50/50: Remove 2 wrong MCQ options
- Skip: Move to next question without penalty

---

## Files to Modify

| File | Changes |
|------|---------|
| `server/database/init.js` | Schema updates, new tables |
| `server/validation/questionValidator.js` | New type validators |
| `server/sockets/gameSocket.js` | Answer validation, combo logic |
| `public/player/game.html` | Frontend rendering, UI components |
| `server/data/questions.json` | Sample questions for new types |

---

## Verification Plan

1. **Database**: Run `npm run db:reset` to apply schema changes
2. **Validation**: Test question import with new types via admin panel
3. **Gameplay**:
   - Test each new question type manually
   - Verify partial credit awards correct XP
   - Test keyboard navigation through all question types
4. **Accessibility**: Test with screen reader (VoiceOver/NVDA)
5. **Mobile**: Test drag-drop touch support on mobile device
6. **Combos**: Verify streak multipliers apply correctly

---

## Implementation Scope (User Selected)

**Selected:** All improvements + New question types + Gamification

### Implementation Order:

**Step 1: Infrastructure** ✅ COMPLETED
- ✅ Update database schema with new columns and type constraints
- ✅ Update question validator with new type definitions

**Step 2: New Question Types** ✅ COMPLETED
- ✅ Output Prediction (`outputpredict`)
- ✅ Matching Pairs (`matching`)
- ✅ Multi-Blanks (`multiblanks`)
- ✅ Visual Match (`visualmatch`)

**Step 3: Enhanced Existing Types** ✅ COMPLETED
- ✅ Partial credit scoring system
- ✅ Improved drag & drop with HTML5 API + touch + keyboard
- ✅ Multi-select spot error support

**Step 4: Gamification** ✅ COMPLETED
- ✅ Combo system with streak multipliers
- ✅ Hint system with auto-generation
- ✅ Power-ups (Time Freeze, 50/50, Skip)
- ✅ New achievement badges

**Step 5: Accessibility & Polish** ✅ COMPLETED
- ✅ Keyboard navigation
- ✅ ARIA labels and screen reader support
- ✅ Focus indicators and reduced motion support

**Step 6: Sample Content** ✅ COMPLETED
- ✅ Add sample questions for each new type (16 questions for new types)
- ✅ Test all functionality end-to-end (validation, syntax checks, DB seeding)
