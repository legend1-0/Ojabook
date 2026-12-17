# Compute cache_position inside the decoder graph: range(past_len, past_len + new_tokens).
import sys, onnx
from onnx import helper, TensorProto
src, dst = sys.argv[1], sys.argv[2]
m = onnx.load(src)
g = m.graph
names = [i.name for i in g.input]
assert "cache_position" in names, names
g.input.remove(next(i for i in g.input if i.name == "cache_position"))
c = lambda n, v: helper.make_node("Constant", [], [n], value=helper.make_tensor(n, TensorProto.INT64, [1] if isinstance(v, list) else [], v if isinstance(v, list) else [v]))
nodes = [
  c("cp_two", [2]), c("cp_one", [1]), c("cp_step", 1),
  helper.make_node("Shape", ["past_key_values.0.decoder.key"], ["cp_past_shape"]),
  helper.make_node("Gather", ["cp_past_shape", "cp_two"], ["cp_past_len1"], axis=0),
  helper.make_node("Shape", ["input_ids"], ["cp_ids_shape"]),
  helper.make_node("Gather", ["cp_ids_shape", "cp_one"], ["cp_seq_len1"], axis=0),
  helper.make_node("Add", ["cp_past_len1", "cp_seq_len1"], ["cp_end1"]),
  helper.make_node("Squeeze", ["cp_past_len1"], ["cp_start"]),
  helper.make_node("Squeeze", ["cp_end1"], ["cp_end"]),
  helper.make_node("Range", ["cp_start", "cp_end", "cp_step"], ["cache_position"]),
]
for n in reversed(nodes): g.node.insert(0, n)
onnx.save(m, dst, save_as_external_data=False)
print("inputs now:", [i.name for i in g.input if not i.name.startswith("past")])
