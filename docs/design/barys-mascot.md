# Barys mascot artwork

Updated 1 December 2026. Created with the built-in Imagegen tool using the user's supplied snow leopard illustration as the reference.

## Integration

- `src/components/Barys.tsx` selects `happy.webp`, `thinking.webp`, or `celebrate.webp` from `public/images/barys/`.
- All three files have transparent alpha and are optimized to 1024 × 1024 WebP using Sharp with quality 90 and alpha quality 100. The visual content comes from Imagegen; conversion only resizes and encodes it.
- The component preserves the 360 × 380 SVG frame, accessible label, mood and className props, existing bobbing/celebration effects, and the site's reduced-motion rule.
- Application logic, caller conditions, routes, curriculum, scoring and API behavior are unchanged.
- Preserve transparency when replacing these assets. Do not include a white background or crop the tail/paws.

## Happy generation prompt

Use case: style-transfer.
Asset type: production website mascot, transparent PNG, square 1024 by 1024 composition.
Input image 1 is the visual reference for a snow leopard cub. Redesign this cub into a polished, original professional mascot for a Kazakh-language English learning website.
Keep the unmistakable SNOW LEOPARD anatomy from the reference: small rounded ears, wide fluffy cheek ruff, large sturdy paws, silver-white coat with charcoal open rosettes, and a very long thick fluffy curved tail. Big expressive turquoise-blue eyes, warm friendly confident closed-mouth smile. Four-legged body, standing in a compact three-quarter pose, head turned toward the viewer; body extending slightly right, tail curling upward on the right, all four paws and entire tail visible.
Style: premium clean hand-drawn 2D character illustration, beautifully controlled dark blue-gray outlines, soft restrained cel shading, thoughtfully placed rosettes, crisp silhouette, tasteful soft highlights. Adult-quality educational brand craft with the cute charm of the reference. Snow white chest and muzzle, soft cool gray coat, turquoise eyes. Only a small mint neckerchief as a subtle accent matching a dark violet/mint learning UI. Not a domestic cat, no pointed ears, no purple fur.
One isolated character, centered and filling about 90% of the canvas with safe breathing room. True transparent alpha background; no scenery, ground, ellipse, white rectangle, cast shadow, text, signature, letters, logos, border, sticker outline, extra characters or props. Clean edges against a dark interface. This is the HAPPY idle state.

## Thinking edit prompt

Use case: precise-object-edit. Asset type: transparent production website mascot mood variant.
Input image is the approved visual identity of Barys, a snow leopard cub. Preserve exactly this character's silver-white fur, charcoal rosettes, turquoise eyes, rounded ears, fluffy cheeks, thick long curved tail, stout paws, mint neckerchief, clean dark blue-gray outlines and polished soft 2D shading. Keep identical canvas framing, square aspect ratio, scale, full-body three-quarter composition and the same proportions. Change only the facial expression and a subtle corresponding pose as specified below.
True transparent alpha background, no background color, no shadows or ground, no text, symbols, question marks, props, signatures, borders, or other characters. All paws, ears and full tail in frame. No domestic cat anatomy or pointed ears.
THINKING mood: gently tilt the head a little, raise one eyebrow in friendly curiosity, eyes looking slightly upward with the same turquoise eye design, closed mouth with a small thoughtful expression. Keep all four sturdy paws on the ground, same body and tail pose. Supportive and attentive, not confused or sad.

## Celebrate edit prompt

Use case: precise-object-edit. Asset type: transparent production website mascot mood variant.
Input image is the approved visual identity of Barys, a snow leopard cub. Preserve exactly this character's silver-white fur, charcoal rosettes, turquoise eyes, rounded ears, fluffy cheeks, thick long curved tail, stout paws, mint neckerchief, clean dark blue-gray outlines and polished soft 2D shading. Keep identical canvas framing, square aspect ratio, scale, full-body three-quarter composition and the same proportions. Change only the facial expression and a subtle corresponding pose as specified below.
True transparent alpha background, no background color, no shadows or ground, no text, symbols, question marks, props, signatures, borders, or other characters. All paws, ears and full tail in frame. No domestic cat anatomy or pointed ears.
CELEBRATE mood: joyful confident expression, bright eyes and a small open-mouth smile. Raise the front paw on the viewer's left in a charming celebratory greeting while the other three paws stay naturally planted. Keep the same compact quadruped silhouette, same curved tail and rosette design. No confetti, sparkles or props; these are handled by the website.

