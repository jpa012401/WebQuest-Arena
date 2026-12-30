# Adding images or video to a PR

Read this before you add images or video to a pull request description.

Use the GitHub CLI's `--attach` flag. Don't commit screenshots to the repo: they stay in its
history for good.

## Before you start

- Check that your `gh` supports it: `gh pr edit --help | grep -- --attach`. If nothing prints,
  update `gh`.
- Check that you're signed in: `gh auth status`.
- Check that the files show test accounts only, with no names, phone numbers, emails, IDs or
  secrets. An upload is hard to take back.

## 1. Put the files and the description in `.scratch/pr-evidence/`

Git must ignore this folder. If `git check-ignore .scratch/pr-evidence` prints nothing from the
repo root, add `.scratch/` to `.gitignore` first.

```text
.scratch/pr-evidence/
  body.md
  1-before.png
  2-after.png
```

For an existing PR, start `body.md` from the current description, because step 3 replaces the
whole description:

```bash
cd .scratch/pr-evidence  # from the repo root
gh pr view PR_NUMBER -R OWNER/REPO --json body -q .body > body.md
```

## 2. Reference the files in `body.md` by relative path

```markdown
## Browser evidence

**Before: the list stays empty**
![Empty list before the fix](./1-before.png)

**After: the list loads**
![Loaded list after the fix](./2-after.png)
```

## 3. Run `gh` from that folder, with one `--attach` per file

New PR (push the branch first):

```bash
cd .scratch/pr-evidence  # from the repo root
gh pr create -R OWNER/REPO --base BASE_BRANCH --head YOUR_BRANCH \
  --title "PR title" --body-file body.md \
  --attach ./1-before.png --attach ./2-after.png
```

Existing PR, from the same folder (**this replaces the whole description**):

```bash
gh pr edit PR_NUMBER -R OWNER/REPO --body-file body.md \
  --attach ./1-before.png --attach ./2-after.png
```

To add an image to the end and keep the current description:

```bash
gh pr edit PR_NUMBER -R OWNER/REPO --attach './2-after.png#Loaded list after the fix'
```

A video is attached the same way, but it has no alt text, so leave off the `#...` part.

## 4. Check the result

```bash
gh pr view PR_NUMBER -R OWNER/REPO --json body -q .body | grep -E 'user-attachments|\]\(\./'
```

Every file should be a `https://github.com/user-attachments/assets/...` link. If a `./file.png`
path is still there, that file didn't upload: attach it again.

## Limits

- Images and videos only, up to 50 files per command.
- If some uploads fail, `gh` still updates the PR with the rest and exits with an error.
