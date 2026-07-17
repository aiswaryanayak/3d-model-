# YOLO ONNX Model Directory

Place your trained YOLO model file here:

```
public/models/best.onnx
```

## Why this location?

1. **Static Asset Serving**: Files in `public/` are served as static assets by Next.js
2. **Browser Access**: The ONNX model needs to be fetched by the browser at runtime
3. **Vercel Compatible**: Static files in `public/` are automatically deployed
4. **No Webpack Processing**: ONNX files shouldn't be processed by bundlers

## Model Requirements

- Format: ONNX (Open Neural Network Exchange)
- Input: RGB image tensor [1, 3, 640, 640] (YOLO default)
- Output: Detection boxes with class probabilities
- Classes: 0 = door, 1 = window (based on your training)

## File Size Note

If `best.onnx` is larger than 100MB, consider:
- Using quantized INT8 version
- Vercel has 100MB limit per static file
- For larger models, use external hosting (S3, CDN)
