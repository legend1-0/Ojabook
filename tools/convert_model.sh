#!/usr/bin/env bash
# Rebuilds models/ojabook-whisper-small-yo from the Hugging Face fine-tune.
# Exact versions matter: newer transformers/torch export a decoder transformers.js can't run.
set -euo pipefail
MODEL=KalineZephyr/whisper-small-yoruba-finetuned
OUT=models/ojabook-whisper-small-yo
python3 -m venv .venv-convert && . .venv-convert/bin/activate
pip install -q "torch==2.5.1" "transformers==4.45.2" "optimum[onnxruntime]==1.24.0" onnx onnxconverter-common
export HF_HUB_DISABLE_XET=1

optimum-cli export onnx --model "$MODEL" --task automatic-speech-recognition-with-past /tmp/yo-onnx
mkdir -p "$OUT/onnx"
cp /tmp/yo-onnx/config.json /tmp/yo-onnx/generation_config.json "$OUT/"
python3 tools/fix_cache_pos.py /tmp/yo-onnx/decoder_model_merged.onnx /tmp/decoder_fixed.onnx

python3 - <<PY
import onnx, shutil
from onnxconverter_common import float16
from onnxruntime.quantization import quantize_dynamic, QuantType
from huggingface_hub import hf_hub_download
out = "$OUT"
# encoder: half precision (8-bit hurt accuracy too much)
onnx.save(float16.convert_float_to_float16(onnx.load("/tmp/yo-onnx/encoder_model.onnx"), keep_io_types=True),
          out + "/onnx/encoder_model_fp16.onnx")
# decoder: 8-bit
quantize_dynamic("/tmp/decoder_fixed.onnx", out + "/onnx/decoder_model_merged_quantized.onnx",
                 weight_type=QuantType.QUInt8, extra_options={"EnableSubgraph": True})
for f in ["tokenizer.json", "tokenizer_config.json"]:
    shutil.copy(hf_hub_download("$MODEL", f), out)
for f in ["preprocessor_config.json", "special_tokens_map.json", "added_tokens.json", "normalizer.json"]:
    shutil.copy(hf_hub_download("openai/whisper-small", f), out)
print("done:", out)
PY
