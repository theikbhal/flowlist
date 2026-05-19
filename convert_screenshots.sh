#!/bin/bash
# Converts all screenshots to Chrome Store format: 1280x800, 24-bit PNG no alpha

INPUT_DIR="/Users/ikbhal/Desktop/projects/workflowy/screenshots"
OUTPUT_DIR="/Users/ikbhal/Desktop/projects/workflowy/screenshots_store"

mkdir -p "$OUTPUT_DIR"

count=0
for f in "$INPUT_DIR"/*.png "$INPUT_DIR"/*.PNG "$INPUT_DIR"/*.jpg "$INPUT_DIR"/*.jpeg; do
  [ -f "$f" ] || continue
  filename=$(basename "$f")
  name="${filename%.*}"
  out="$OUTPUT_DIR/${name}_store.png"

  # Resize to 1280x800 (fill/crop center), flatten alpha to white background, save as 24-bit PNG
  sips \
    --resampleHeightWidth 800 1280 \
    --padToHeightWidth 800 1280 \
    --padColor FFFFFF \
    "$f" \
    --out "$out"

  # Remove alpha channel using sips
  sips -s format png "$out" --out "$out" > /dev/null 2>&1

  count=$((count + 1))
  echo "✓ $filename → ${name}_store.png"
done

echo ""
echo "Done! $count screenshots converted."
echo "Find them at: $OUTPUT_DIR"
