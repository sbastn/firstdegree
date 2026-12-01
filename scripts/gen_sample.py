"""Generate a synthetic network.json for the viewer. No real people."""
import json, random, sys
from datetime import datetime, timedelta

random.seed(7)
NOW = datetime(2026, 12, 1, 9, 30)

people = [
    ("Marta Lindqvist", "Head of Product at a logistics startup"),
    ("Tomás Ferreira", "Staff Engineer, payments"),
    ("Aisha Rahman", "Design Director, healthcare SaaS"),
    ("Jonas Weber", "Founder, two-person dev studio"),
    ("Priya Nair", "UX Researcher"),
    ("Daniel Okafor", "Engineering Manager, platform"),
    ("Lucía Moreno", "Product Designer, fintech"),
    ("Ben Hartley", "CTO, B2B analytics"),
    ("Yuki Tanaka", "Frontend Engineer, design systems"),
    ("Clara Dubois", "VP Customer Success"),
    ("Omar Haddad", "Product Manager, marketplaces"),
    ("Sofia Rossi", "Freelance brand designer"),
    ("Erik Johansson", "Developer Advocate"),
    ("Hannah Kim", "COO, early-stage climate company"),
]
# People you follow but aren't connected to (creators, writers).
followed = [
    ("Rhea Castellanos", "Writes about product strategy · 80k followers"),
    ("Mateo Lindgren", "Design systems newsletter · 45k followers"),
    ("Ines Okonkwo", "Founder coach, ex-YC · 120k followers"),
    ("Arjun Mehta", "Engineering leadership essays · 60k followers"),
]
people = [(n, h, "connection") for n, h in people] + [(n, h, "following") for n, h in followed]
others = ["Grace Liu", "Pedro Alves", "Nina Petrova", "Sam Carter", "Leila Ahmadi", "Victor Hugo Reyes"]

post_texts = [
    "We cut our onboarding from 9 steps to 4. Activation went up, support tickets went down. Notes on what we removed and why.",
    "Hot take: most design systems fail because nobody owns the boring parts. Tokens are easy. Deprecation is hard.",
    "Shipped the thing we've been stuck on since March. The fix wasn't technical, it was getting three teams in one room.",
    "Hiring a senior frontend engineer. Remote in EU. We care more about taste than frameworks.",
    "Five things I learned running 40 customer interviews this quarter. #4 surprised me.",
    "Our status page used to be green while customers were angry. Here's how we changed what we measure.",
    "Wrote up how we migrated off a legacy checkout without a big-bang rewrite.",
    "Unpopular opinion: your roadmap is a list of guesses. Treat it that way and planning gets easier.",
    "Small team, big client. What I'd do differently if I started the project again.",
    "Spoke at a meetup about accessible forms. Slides and the checklist we use are in the comments.",
    "Burnout is a planning problem before it's a people problem.",
    "We replaced our weekly status meeting with a written update. Six months in, here's the honest review.",
]
snippets = [
    "Why we stopped doing quarterly OKRs",
    "A field guide to pricing pages that convert",
    "The case against dark patterns in cancellation flows",
    "What AI tooling actually changed on our team",
    "Postmortem: the outage that taught us about retries",
    "Design critique without the ego",
    "How we run discovery with only one designer",
    "Notes from a year of shipping weekly",
    "The hidden cost of feature flags",
    "Speed is a feature: shaving 2s off first load",
]
comments = [
    "This matches what we saw. The hardest part was convincing sales.",
    "Would love to read more about how you measured this.",
    "Strong agree on the ownership point.",
    "We tried this and rolled it back. Curious what made it stick for you.",
    "Saving this for our next planning cycle.",
    "The bit about deprecation is underrated.",
    "Congrats to the whole team, this was a long one.",
    "Which tool did you end up using for the interviews?",
]
kinds = ["like", "like", "like", "celebrate", "insightful", "support", "love", "funny"]


# A few posts many of your people engaged with, so convergence shows up.
hot = [
    ("Grace Liu", "Why we stopped doing quarterly OKRs"),
    ("Pedro Alves", "The case against dark patterns in cancellation flows"),
    ("Nina Petrova", "What AI tooling actually changed on our team"),
]


def target(name):
    if random.random() < 0.5:
        return random.choice(hot)
    return (random.choice(others + [n for n, *_ in people if n != name]), random.choice(snippets))


def ago(max_days):
    return (NOW - timedelta(minutes=random.randint(20, max_days * 24 * 60))).isoformat(timespec="minutes")


out = []
for i, (name, headline, relation) in enumerate(people):
    activity = random.choice([3, 14, 30, 60])  # how recently active this person is
    pid = name.lower().replace(" ", "-").replace("á", "a").replace("í", "i")
    if relation == "following":
        activity = random.choice([3, 7])  # creators post often
    p = {
        "id": pid,
        "name": name,
        "headline": headline,
        "relation": relation,
        "profileUrl": "",
        "posts": [
            {"date": ago(activity), "text": txt, "url": ""}
            for txt in random.sample(post_texts, random.choice([2, 3]) if relation == "following" else random.choice([0, 1, 1, 2, 3]))
        ],
        "reactions": [
            {"date": ago(activity), "kind": random.choice(kinds),
             "onPostBy": t[0], "snippet": t[1], "url": ""}
            for t in (target(name) for _ in range(random.choice([1, 2, 3, 4])))
        ],
        "comments": [
            {"date": ago(activity), "text": c, "onPostBy": t[0], "snippet": t[1], "url": ""}
            for c, t in ((c, target(name)) for c in random.sample(comments, random.choice([0, 0, 1, 2])))
        ],
    }
    for k in ("posts", "reactions", "comments"):
        p[k].sort(key=lambda x: x["date"], reverse=True)
    out.append(p)

json.dump({"capturedAt": NOW.isoformat(timespec="minutes"), "synthetic": True, "people": out},
          open(sys.argv[1], "w"), indent=2, ensure_ascii=False)
