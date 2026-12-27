"""Train a small token-role tagger. Optional examples illustrate ambiguous word endings."""
import json
import random
import sys
from pathlib import Path
import torch
from torch import nn

torch.set_num_threads(1)
torch.manual_seed(2411)
rnd = random.Random(2411)
root = Path(__file__).resolve().parent
config = json.loads((root / "language.json").read_text(encoding="utf-8"))
patterns = json.loads((root.parent / "fly-brain/patterns.json").read_text(encoding="utf-8"))["train"] + config["train"]
suffix = {} if "--plain" in sys.argv else config["suffix"]


def feature(word):
    for group, endings in suffix.items():
        if len(word) > 3 and word.endswith(tuple(endings)):
            return group
    return word


vocab = ["<unk>"] + sorted({feature(t) for t in " ".join(patterns).split()} - {"K", "V"} | {"в", "на", "у", "под"})
index = {s: i for i, s in enumerate(vocab)}


items = ["ключ", "маленький компас", "старый билет лены", "мой новый коричневый ремень"]
if "--extra" in sys.argv:
    items.extend(["диван", "старый барабан", "красный кафтан лены", "новый сарафан оли",
                  "маленький диван лены", "медный кувшин", "бархатный тюльпан", "новый серый кафтан лены"])


def sample():
    pattern = rnd.choice(patterns)
    words, roles = [], []
    for token in pattern.split():
        if token == "K":
            item = rnd.choice(items)
            words.extend(item.split())
            roles.extend([3 if "где" in pattern or "куда" in pattern else 1] * len(item.split()))
        elif token == "V":
            place = rnd.choice(["в сейфе", "на чердаке", "у двери", "под кроватью", "в нижнем отсеке", "на синей подушке"])
            words.extend(place.split())
            roles.extend([2] * len(place.split()))
        else:
            words.append(token)
            roles.append(0)
    return [index.get(feature(w), 0) for w in words], roles


class Tagger(nn.Module):
    def __init__(self):
        super().__init__()
        self.emb = nn.Embedding(len(vocab), 12)
        self.rnn = nn.GRU(12, 16, bidirectional=True, batch_first=True)
        self.head = nn.Linear(32, 4)

    def forward(self, x, lengths):
        packed = nn.utils.rnn.pack_padded_sequence(self.emb(x), lengths, batch_first=True,
                                                   enforce_sorted=False)
        out, _ = self.rnn(packed)
        return self.head(nn.utils.rnn.pad_packed_sequence(out, batch_first=True)[0])


net = Tagger()
opt = torch.optim.Adam(net.parameters(), lr=0.01)
for step in range(320):
    batch = [sample() for _ in range(48)]
    lengths = [len(x) for x, _ in batch]
    pad = lambda j, v: nn.utils.rnn.pad_sequence([torch.tensor(b[j]) for b in batch],
                                                 batch_first=True, padding_value=v)
    scores = net(pad(0, 0), lengths)
    loss = nn.functional.cross_entropy(scores.transpose(1, 2), pad(1, -100))
    opt.zero_grad()
    loss.backward()
    opt.step()

with torch.no_grad():
    x = torch.tensor([sample()[0]])
    ref = net(x, [x.size(1)])[0]
data = dict(vocab=vocab, suffix=suffix, torch=str(torch.__version__), steps=320, batch=48,
            check=dict(ids=x[0].tolist(), logits=ref.tolist()),
            parameters=sum(p.numel() for p in net.parameters()),
            weights={k: v.tolist() for k, v in net.state_dict().items()})
Path("extra.json" if "--extra" in sys.argv else ("reader.json" if suffix else "plain.json")).write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":"))+"\n",
                               encoding="utf-8")
print("parameters", data["parameters"], "last training loss", loss.item())
