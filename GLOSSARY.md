# WebQuest Arena

A live classroom quiz about web development, played as a quest.

## Language

**Host**:
The teacher who creates and runs a session, and whoever has entered the PIN.
_Avoid_: admin, moderator, game master

**Student**:
A person playing on their own device.
_Avoid_: user

**Player**:
One student's place in one session, with its nickname, avatar, XP and progress. The same student who starts over is a new player.
_Avoid_: user, participant

**Session**:
One run of the game by one class, from the lobby to the end, with its own copy of the questions.
_Avoid_: game, match, quiz

**Room code**:
The six characters students type to join a session.
_Avoid_: PIN, session ID

**PIN**:
The secret that opens the host pages. Students never see it.
_Avoid_: password, room code

**Realm**:
One of the nine topics, played in order as a stage of the quest.
_Avoid_: level, category, topic

**Quest**:
One player's whole run through every realm of a session.
_Avoid_: game, run

**Level**:
A rank that grows with XP, such as "Coder". It has nothing to do with realms or difficulty.
_Avoid_: stage, difficulty

**Question bank**:
The questions the host can edit, which new sessions copy from.
_Avoid_: quiz, database

**Preset question**:
One of the 108 questions that come with the app. Loading the bank again puts them back.
_Avoid_: default, sample

**Attempt**:
One player's try at one question, from when it opens until it is answered, skipped or timed out.
_Avoid_: answer, submission

**Outcome**:
How an attempt ended: correct, partial, wrong, skipped or timeout.
_Avoid_: status, result

**Partial credit**:
XP for a question with several parts when only some are right. It neither grows nor breaks a streak.
_Avoid_: half marks

**Streak**:
How many questions in a row the player got fully right.
_Avoid_: combo

**Combo**:
The multiplier that a streak gives to XP.
_Avoid_: streak, bonus

**Speed bonus**:
Extra XP for a right answer in under half the time limit.
_Avoid_: time bonus

**Realm bonus**:
XP paid once for finishing a realm, however well it went.
_Avoid_: completion bonus

**Power-up**:
Help that costs XP, once per question: Time Freeze, 50/50 or Skip.
_Avoid_: boost, item

**Hint**:
Help that costs a share of the XP the question pays, not XP the player already has.
_Avoid_: power-up, clue

**Late joiner**:
A student who joins after the session started. They start at the first question.
_Avoid_: latecomer

**Kick**:
The host removes a player and everything they did from a session.
_Avoid_: ban, remove
