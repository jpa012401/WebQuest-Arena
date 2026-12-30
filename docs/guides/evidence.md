# Evidence

Read this when the maintainer asks for evidence. To put the finished files in a pull request, see
`docs/guides/pr-attachments.md`.

## The rule

When the maintainer asks for evidence, **create an annotated image or video.** A text summary, a
pasted log or "the tests pass" does not count: the maintainer has to see the behaviour without
rerunning it.

- **Image** for a state: an error message, a loaded list, a layout. For a fix, take one before
  and one after, of the same screen with the same data.
- **Video** for anything that happens over time: a flow, a race, an animation. Keep it to the
  steps that matter.
- **Capture the real thing running.** Never mock up, generate or retouch the behaviour shown.
  Annotations are the only marks you add.
- **For work with no UI**, capture the terminal or the API response, and annotate that.
- **Save it in `.scratch/pr-evidence/`** in the repo, even when there is no PR. Git ignores
  `.scratch/`. Never save it on the Desktop or in a tracked folder.
- If you can't capture it, say so and say why. Don't hand over text and call it evidence.

## Where to save it

From the repo root, create the folder and check that git ignores it:

```bash
mkdir -p .scratch/pr-evidence
git check-ignore .scratch/pr-evidence
```

If the second command prints nothing, add `.scratch/` to `.gitignore` before you save anything.

## Annotating

An unannotated screenshot makes the reader search for the point. Every file needs:

1. A box or an arrow on the exact thing that proves the claim.
2. A short label that says what it shows, for example "After: 12 orders load". For a video, show
   the label on screen during the step it describes.

Keep the marks off the content they point to. Open the finished file and check that the labels
are readable and point to the right place. For a video, check a frame from each labelled step.

Use any tool that does this. This example uses Python with Pillow 10.1 or later (`x, y` are
pixels from the top left):

```python
from PIL import Image, ImageDraw, ImageFont

img = Image.open("raw.png").convert("RGB")
# For a video, draw on a transparent layer of the video's size instead:
# img = Image.new("RGBA", (1280, 720))
draw = ImageDraw.Draw(img)
draw.rectangle((40, 120, 600, 300), outline="red", width=4)
font = ImageFont.load_default(size=28)
label, at = "After: 12 orders load", (40, 80)
draw.rectangle(draw.textbbox(at, label, font=font), fill="white")
draw.text(at, label, fill="red", font=font)
img.save("2-after.png")  # for a video: label.png
```

For a video, `ffmpeg` then shows that layer during the step, here from second 2 to second 5:

```bash
ffmpeg -i raw.mp4 -i label.png \
  -filter_complex "overlay=enable='between(t,2,5)'" -pix_fmt yuv420p 2-after.mp4
```

## Private data

Use test accounts only. Crop out names, phone numbers, emails, IDs and secrets, or cover them
with a solid box. Don't blur them: blurred text can sometimes be recovered. Check every part of
a video, not only the first frame.
