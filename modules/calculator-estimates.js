// Read-only standalone calculator math, extracted from original loading-tools.
// Estimates do not issue training prescriptions or claim a physical load is available.
const E1RM_REP_CAP = 12;
export function readLoadingNumber(input, { min = 0, max = Infinity, integer = false } = {}) {
    const raw = input == null ? '' : String(input).trim();
    if (!raw) return { status: 'empty', value: null };
    const valid = typeof input === 'number' || /^(?:\d+(?:\.\d+)?|\.\d+)$/.test(raw);
    const value = Number(raw);
    return valid && Number.isFinite(value) && value >= min && value <= max && (!integer || Number.isInteger(value))
        ? { status: 'valid', value } : { status: 'invalid', value: null };
}

export function repMaxPreview(weightInput, repsInput, unit) {
    const weight = readLoadingNumber(weightInput, { min: Number.MIN_VALUE });
    const reps = readLoadingNumber(repsInput, { min: 1, max: E1RM_REP_CAP, integer: true });
    if (weight.status === 'invalid' || reps.status === 'invalid' || !['lb', 'kg'].includes(unit))
        return { status: 'invalid', maxReps: E1RM_REP_CAP, weightStatus: weight.status, repsStatus: reps.status };
    if (weight.status === 'empty' || reps.status === 'empty') return { status: 'empty', maxReps: E1RM_REP_CAP };
    const oneRM = Math.round(weight.value * (1 + reps.value / 30)), increment = unit === 'lb' ? 5 : 2.5;
    if (!Number.isFinite(oneRM)) return { status: 'invalid', maxReps: E1RM_REP_CAP };
    return { status: 'valid', oneRM, increment, maxReps: E1RM_REP_CAP,
        percentages: [100, 95, 90, 85, 80, 75, 70, 65, 60].map(percent =>
            ({ percent, load: Math.floor(oneRM * percent / 100 / increment) * increment })) };
}

