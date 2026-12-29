"""
MaktabOS Automated Timetable Solver (Phase 2 Service)
Uses Google OR-Tools CP-SAT to generate up to 3 conflict-free timetable variants
minimizing teacher idle gaps ("oyna") and placing hard subjects in morning slots.
When INFEASIBLE, performs capacity diagnostics and returns Uzbek conflict suggestions.
"""

from collections import defaultdict
from typing import Any, Dict, List, Literal, Optional, Tuple
from fastapi import FastAPI
from pydantic import BaseModel, Field
from ortools.sat.python import cp_model

app = FastAPI(title="MaktabOS Timetable Solver", version="1.0.0")


class AssignmentIn(BaseModel):
    id: str
    class_id: str
    class_name: str
    subject_id: str
    subject_name: str
    teacher_id: str
    teacher_name: str
    room_id: Optional[str] = None
    room_name: Optional[str] = None
    hours_per_week: int = Field(ge=1, le=20)
    is_hard_subject: bool = False


class BlockedSlotIn(BaseModel):
    target_type: Literal["TEACHER", "ROOM", "SUBJECT"]
    target_id: str
    day: int = Field(ge=1, le=6)
    slot: int = Field(ge=1, le=10)


class SolverPreferences(BaseModel):
    minimize_teacher_gaps: bool = True
    hard_subjects_morning: bool = True


class SolverRequest(BaseModel):
    school_id: str
    days: int = Field(default=5, ge=1, le=6)
    slots_per_day: int = Field(default=7, ge=1, le=10)
    lunch_slot: Optional[int] = 6
    assignments: List[AssignmentIn] = []
    blocked_slots: List[BlockedSlotIn] = []
    preferences: SolverPreferences = SolverPreferences()
    variant_count: int = Field(default=3, ge=1, le=5)


def diagnose_conflicts(req: SolverRequest, active_slots: List[int]) -> List[Dict[str, Any]]:
    conflicts: List[Dict[str, Any]] = []
    blocked_teacher: Dict[str, set] = defaultdict(set)
    blocked_room: Dict[str, set] = defaultdict(set)
    blocked_subject: Dict[str, set] = defaultdict(set)

    for b in req.blocked_slots:
        if b.target_type == "TEACHER":
            blocked_teacher[b.target_id].add((b.day, b.slot))
        elif b.target_type == "ROOM":
            blocked_room[b.target_id].add((b.day, b.slot))
        elif b.target_type == "SUBJECT":
            blocked_subject[b.target_id].add((b.day, b.slot))

    all_pairs = {(d, s) for d in range(1, req.days + 1) for s in active_slots}

    # Check per-assignment feasibility
    for a in req.assignments:
        open_pairs = [
            p for p in all_pairs
            if p not in blocked_teacher[a.teacher_id]
            and p not in blocked_subject[a.subject_id]
            and (not a.room_id or p not in blocked_room[a.room_id])
        ]
        if len(open_pairs) < a.hours_per_week:
            conflicts.append({
                "title": f"{a.teacher_name} — {a.class_name} ({a.subject_name})",
                "detail": (
                    f"Haftada {a.hours_per_week} soat dars kerak, lekin cheklovlar sababli "
                    f"atigi {len(open_pairs)} ta ochiq katak qolgan."
                ),
                "suggestions": [
                    f"{a.teacher_name} uchun yopilgan soatlarni ochish",
                    f"{a.subject_name} fani bo'yicha cheklovlarni kamaytirish",
                ],
            })
        max_possible_with_daily_cap = len({d for d, _ in open_pairs}) * 2
        if max_possible_with_daily_cap < a.hours_per_week:
            conflicts.append({
                "title": f"{a.class_name} · {a.subject_name} kunlik cheklovi",
                "detail": (
                    f"Bir kunda ko'pi bilan 2 soat ruxsat etilgan: {len({d for d, _ in open_pairs})} kunda "
                    f"maksimal {max_possible_with_daily_cap} soat, talab {a.hours_per_week} soat."
                ),
                "suggestions": [
                    "Qo'shimcha o'qish kunini ochish",
                    "Haftalik soat yuklamasini qayta ko'rish",
                ],
            })

    # Check teacher capacity
    teacher_hours: Dict[str, int] = defaultdict(int)
    teacher_names: Dict[str, str] = {}
    for a in req.assignments:
        teacher_hours[a.teacher_id] += a.hours_per_week
        teacher_names[a.teacher_id] = a.teacher_name

    for tid, required in teacher_hours.items():
        open_count = len(all_pairs - blocked_teacher[tid])
        if required > open_count:
            conflicts.append({
                "title": f"Ustoz yuklamasi: {teacher_names[tid]}",
                "detail": f"{required} soat dars belgilangan, lekin ochiq kataklar soni {open_count} ta.",
                "suggestions": [
                    f"{teacher_names[tid]} ning yopiq soatlarini ochish",
                    "Yuklamaning bir qismini boshqa ustozga o'tkazish",
                ],
            })

    # Check room capacity
    room_hours: Dict[str, int] = defaultdict(int)
    room_names: Dict[str, str] = {}
    for a in req.assignments:
        if a.room_id:
            room_hours[a.room_id] += a.hours_per_week
            room_names[a.room_id] = a.room_name or a.room_id

    for rid, required in room_hours.items():
        open_count = len(all_pairs - blocked_room[rid])
        if required > open_count:
            conflicts.append({
                "title": f"Xona sig'imi: {room_names[rid]}",
                "detail": f"{required} soat dars bor, ochiq joy esa {open_count} ta.",
                "suggestions": [
                    f"{room_names[rid]} xonasida yopiq soatlarni ochish",
                    "Qo'shimcha xona biriktirish",
                ],
            })

    # Check class capacity
    class_hours: Dict[str, int] = defaultdict(int)
    class_names: Dict[str, str] = {}
    for a in req.assignments:
        class_hours[a.class_id] += a.hours_per_week
        class_names[a.class_id] = a.class_name

    for cid, required in class_hours.items():
        if required > len(all_pairs):
            conflicts.append({
                "title": f"Sinf yuklamasi: {class_names[cid]}",
                "detail": f"{required} soat talab qilingan, haftalik mavjud dars soati {len(all_pairs)} ta.",
                "suggestions": [
                    "Kunlik dars soatlari sonini oshirish",
                    "Haftalik yuklamani kamaytirish",
                ],
            })

    if not conflicts:
        conflicts.append({
            "title": "Cheklovlar o'zaro ziddiyatga tushdi",
            "detail": "Barcha alohida sig'imlar yetarli ko'rinsa-da, bir vaqtdagi bandlik sababli yechim chiqmadi.",
            "suggestions": [
                "Eng ko'p band ustoz yoki xona cheklovlarini yumshatish",
                "Bir kunda ko'proq dars soatini ruxsat etish",
            ],
        })

    return conflicts


def build_and_solve_variant(
    req: SolverRequest,
    active_slots: List[int],
    forbidden_solutions: List[List[Tuple[str, int, int]]],
    seed: int,
) -> Optional[Dict[str, Any]]:
    model = cp_model.CpModel()

    blocked_teacher = defaultdict(set)
    blocked_room = defaultdict(set)
    blocked_subject = defaultdict(set)
    for b in req.blocked_slots:
        if b.target_type == "TEACHER":
            blocked_teacher[b.target_id].add((b.day, b.slot))
        elif b.target_type == "ROOM":
            blocked_room[b.target_id].add((b.day, b.slot))
        elif b.target_type == "SUBJECT":
            blocked_subject[b.target_id].add((b.day, b.slot))

    # Decision variables x[(a_idx, day, slot)]
    x: Dict[Tuple[int, int, int], cp_model.IntVar] = {}
    for ai, a in enumerate(req.assignments):
        for d in range(1, req.days + 1):
            for s in active_slots:
                if (d, s) in blocked_teacher[a.teacher_id]:
                    continue
                if (d, s) in blocked_subject[a.subject_id]:
                    continue
                if a.room_id and (d, s) in blocked_room[a.room_id]:
                    continue
                x[(ai, d, s)] = model.NewBoolVar(f"x_{ai}_{d}_{s}")

    # Hard 1: exact hours_per_week for each assignment
    for ai, a in enumerate(req.assignments):
        vars_for_a = [v for (idx, _, _), v in x.items() if idx == ai]
        if len(vars_for_a) < a.hours_per_week:
            return None
        model.Add(sum(vars_for_a) == a.hours_per_week)

    # Hard 2: max 2 lessons of the same assignment per day
    for ai in range(len(req.assignments)):
        for d in range(1, req.days + 1):
            day_vars = [x[(ai, d, s)] for s in active_slots if (ai, d, s) in x]
            if day_vars:
                model.Add(sum(day_vars) <= 2)

    # Hard 3: no double-booking per class, teacher, room
    by_class: Dict[Tuple[str, int, int], List[cp_model.IntVar]] = defaultdict(list)
    by_teacher: Dict[Tuple[str, int, int], List[cp_model.IntVar]] = defaultdict(list)
    by_room: Dict[Tuple[str, int, int], List[cp_model.IntVar]] = defaultdict(list)

    for (ai, d, s), var in x.items():
        a = req.assignments[ai]
        by_class[(a.class_id, d, s)].append(var)
        by_teacher[(a.teacher_id, d, s)].append(var)
        if a.room_id:
            by_room[(a.room_id, d, s)].append(var)

    for group in (by_class, by_teacher, by_room):
        for vars_list in group.values():
            if len(vars_list) > 1:
                model.Add(sum(vars_list) <= 1)

    # Exclude previous solutions to produce distinct variants
    for prev in forbidden_solutions:
        matched_vars = []
        for (a_id, d, s) in prev:
            ai = next((idx for idx, a in enumerate(req.assignments) if a.id == a_id), None)
            if ai is not None and (ai, d, s) in x:
                matched_vars.append(x[(ai, d, s)])
        if matched_vars:
            model.Add(sum(matched_vars) <= len(matched_vars) - 1)

    # Soft objectives
    objective_terms = []
    teacher_ids = sorted({a.teacher_id for a in req.assignments})
    if req.preferences.minimize_teacher_gaps:
        for tid in teacher_ids:
            for d in range(1, req.days + 1):
                slot_used = {}
                for s in active_slots:
                    t_vars = by_teacher.get((tid, d, s), [])
                    if t_vars:
                        u = model.NewBoolVar(f"tu_{tid}_{d}_{s}")
                        model.Add(u == sum(t_vars))
                        slot_used[s] = u
                if len(slot_used) >= 2:
                    # Penalize idle slot between two active slots (simple linear gap proxy)
                    ordered = sorted(slot_used.keys())
                    for idx in range(1, len(ordered) - 1):
                        s_mid = ordered[idx]
                        gap_var = model.NewBoolVar(f"gap_{tid}_{d}_{s_mid}")
                        # gap_var = 1 if there is an active lesson before and after while s_mid is idle
                        before = model.NewBoolVar(f"bef_{tid}_{d}_{s_mid}")
                        after = model.NewBoolVar(f"aft_{tid}_{d}_{s_mid}")
                        b_sum = sum(slot_used[p] for p in ordered[:idx])
                        a_sum = sum(slot_used[p] for p in ordered[idx + 1 :])
                        model.Add(b_sum >= 1).OnlyEnforceIf(before)
                        model.Add(b_sum == 0).OnlyEnforceIf(before.Not())
                        model.Add(a_sum >= 1).OnlyEnforceIf(after)
                        model.Add(a_sum == 0).OnlyEnforceIf(after.Not())
                        model.Add(gap_var >= before + after - slot_used[s_mid] - 1)
                        objective_terms.append(gap_var * 5)

    if req.preferences.hard_subjects_morning:
        for (ai, d, s), var in x.items():
            if req.assignments[ai].is_hard_subject and s >= 4:
                objective_terms.append(var * (s - 2))

    # Small deterministic jitter for diversity across variants
    if seed > 0:
        for idx, ((ai, d, s), var) in enumerate(x.items()):
            if (idx + seed) % 7 == 0:
                objective_terms.append(var)

    if objective_terms:
        model.Minimize(sum(objective_terms))

    solver = cp_model.CpSolver()
    solver.parameters.max_time_in_seconds = 5.0
    solver.parameters.random_seed = 42 + seed * 17
    status = solver.Solve(model)

    if status not in (cp_model.OPTIMAL, cp_model.FEASIBLE):
        return None

    chosen_slots = []
    solution_sig: List[Tuple[str, int, int]] = []
    teacher_day_slots: Dict[Tuple[str, int], List[int]] = defaultdict(list)
    hard_late = 0

    for (ai, d, s), var in sorted(x.items(), key=lambda item: (item[0][1], item[0][2], item[0][0])):
        if solver.Value(var) == 1:
            a = req.assignments[ai]
            chosen_slots.append({
                "assignment_id": a.id,
                "class_id": a.class_id,
                "class_name": a.class_name,
                "subject_id": a.subject_id,
                "subject_name": a.subject_name,
                "teacher_id": a.teacher_id,
                "teacher_name": a.teacher_name,
                "room_id": a.room_id,
                "room_name": a.room_name,
                "day_of_week": d,
                "slot_number": s,
            })
            solution_sig.append((a.id, d, s))
            teacher_day_slots[(a.teacher_id, d)].append(s)
            if a.is_hard_subject and s >= 4:
                hard_late += 1

    # Exact teacher idle gaps count (excluding lunch slot between slots)
    teacher_gaps = 0
    for (_, _), slots_list in teacher_day_slots.items():
        if len(slots_list) <= 1:
            continue
        s_min, s_max = min(slots_list), max(slots_list)
        occupied = set(slots_list)
        for s in range(s_min, s_max + 1):
            if s != req.lunch_slot and s not in occupied:
                teacher_gaps += 1

    return {
        "slots": chosen_slots,
        "sig": solution_sig,
        "teacher_gaps": teacher_gaps,
        "hard_subjects_late": hard_late,
        "unmet_preferences": (teacher_gaps > 0 and req.preferences.minimize_teacher_gaps)
        + (hard_late if req.preferences.hard_subjects_morning else 0),
    }


@app.get("/health")
def health() -> Dict[str, Any]:
    return {"status": "ok", "engine": "ortools-cp-sat"}


@app.post("/solve")
def solve(req: SolverRequest) -> Dict[str, Any]:
    active_slots = [s for s in range(1, req.slots_per_day + 1) if s != req.lunch_slot]

    if not req.assignments:
        return {
            "school_id": req.school_id,
            "engine": "ortools-cp-sat",
            "status": "EMPTY",
            "variants": [],
            "conflicts": [
                {
                    "title": "Yuklama kiritilmagan",
                    "detail": "Jadval tuzish uchun kamida bitta fan-ustoz-sinf yuklamasi kerak.",
                    "suggestions": ["Ma'lumot kiritish bo'limidan yuklama qo'shing."],
                }
            ],
        }

    variants: List[Dict[str, Any]] = []
    forbidden: List[List[Tuple[str, int, int]]] = []

    for i in range(req.variant_count):
        res = build_and_solve_variant(req, active_slots, forbidden, seed=i)
        if res is None:
            break
        forbidden.append(res["sig"])
        variants.append({
            "variant_number": i + 1,
            "teacher_gaps": res["teacher_gaps"],
            "hard_subjects_late": res["hard_subjects_late"],
            "unmet_preferences": res["unmet_preferences"],
            "slots": res["slots"],
        })

    if not variants:
        return {
            "school_id": req.school_id,
            "engine": "ortools-cp-sat",
            "status": "INFEASIBLE",
            "variants": [],
            "conflicts": diagnose_conflicts(req, active_slots),
        }

    # Sort best variant first (fewest teacher gaps, fewest late hard subjects)
    variants.sort(key=lambda v: (v["teacher_gaps"], v["hard_subjects_late"]))
    for idx, v in enumerate(variants):
        v["variant_number"] = idx + 1

    return {
        "school_id": req.school_id,
        "engine": "ortools-cp-sat",
        "status": "OPTIMAL",
        "variants": variants,
        "conflicts": [],
    }
