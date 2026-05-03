
/**
 * 劳动争议胜诉率预估规则引擎
 * 基于《中华人民共和国劳动合同法》及相关司法解释
 * 采用简化的if-else逻辑树，便于理解和维护
 */

function calculateWinRate(caseInfo) {
    const { workYears, hasContract, unpaidSalary, hasEvidence } = caseInfo;
    
    const BASE_WIN_RATE = 50;
    let winRate = BASE_WIN_RATE;
    let factors = [];
    let compensation = 0;
    let compensationBreakdown = [];

    function clampWinRate(value) {
        return Math.max(0, Math.min(100, value));
    }

    function addFactor(name, impactValue, description, positive) {
        const oldRate = winRate;
        winRate = clampWinRate(winRate + impactValue);
        const actualImpact = winRate - oldRate;
        
        if (actualImpact !== 0) {
            const impactDisplay = actualImpact > 0 ? `+${actualImpact}%` : `${actualImpact}%`;
            factors.push({
                name: name,
                impact: impactDisplay,
                impactValue: actualImpact,
                originalImpactValue: impactValue,
                description: description,
                positive: positive,
                weight: Math.abs(actualImpact)
            });
        }
    }

    if (hasContract) {
        addFactor("有劳动合同", 30, "根据《劳动合同法》，劳动合同是证明劳动关系最直接的证据", true);
    } else {
        addFactor("无劳动合同", -15, "需提供工资条、考勤记录等证明事实劳动关系", false);
    }

    if (hasEvidence) {
        addFactor("有充分证据", 40, "证据包括工资条、考勤记录、工作邮件、聊天记录等", true);
    } else {
        addFactor("缺乏证据", -25, "打官司讲证据，空口无凭难以获得支持", false);
    }

    if (workYears > 0) {
        const yearsFactor = Math.min(workYears * 2, 10);
        addFactor(`工作年限 ${workYears} 年`, yearsFactor, "工作年限越长，证据链越完整，胜诉可能性稍高", true);
    }

    if (unpaidSalary > 0) {
        if (hasEvidence) {
            addFactor("欠薪金额明确", 10, "有证据支持的欠薪金额，仲裁/法院通常会支持", true);
        } else {
            addFactor("欠薪金额存疑", -5, "无证据证明具体欠薪金额，难以全额支持", false);
        }
    }

    winRate = clampWinRate(winRate);

    const totalWeight = factors.reduce((sum, f) => sum + Math.abs(f.impactValue), 0);
    factors.forEach(f => {
        f.weightPercentage = totalWeight > 0 ? Math.round((Math.abs(f.impactValue) / totalWeight) * 100) : 0;
    });

    compensation = calculateCompensation(caseInfo, winRate, compensationBreakdown);

    return {
        winRate: winRate,
        baseWinRate: BASE_WIN_RATE,
        winRateLevel: getWinRateLevel(winRate),
        estimatedCompensation: compensation,
        factors: factors,
        totalWeight: totalWeight,
        compensationBreakdown: compensationBreakdown,
        legalBasis: getLegalBasis()
    };
}

function calculateCompensation(caseInfo, winRate, breakdown) {
    const { workYears, hasContract, unpaidSalary, hasEvidence } = caseInfo;
    let total = 0;

    if (unpaidSalary > 0) {
        let salarySupportRate = 0;
        if (hasEvidence && hasContract) {
            salarySupportRate = 0.95;
        } else if (hasEvidence) {
            salarySupportRate = 0.75;
        } else if (hasContract) {
            salarySupportRate = 0.6;
        } else {
            salarySupportRate = 0.3;
        }
        
        const supportedSalary = Math.round(unpaidSalary * salarySupportRate);
        total += supportedSalary;
        breakdown.push({
            item: "欠薪金额",
            amount: supportedSalary,
            supportRate: `${Math.round(salarySupportRate * 100)}%`,
            description: `根据证据充分程度，预估支持比例为 ${Math.round(salarySupportRate * 100)}%`
        });
    }

    if (workYears > 0) {
        const monthlySalary = estimateMonthlySalary(unpaidSalary, workYears);
        let economicCompensation = 0;
        
        if (hasContract) {
            economicCompensation = Math.round(monthlySalary * workYears);
        } else {
            economicCompensation = Math.round(monthlySalary * workYears * 0.6);
        }
        
        total += economicCompensation;
        breakdown.push({
            item: "经济补偿金",
            amount: economicCompensation,
            formula: `月工资 × 工作年限`,
            description: `根据《劳动合同法》第47条，每满1年支付1个月工资`
        });
    }

    if (!hasContract && workYears > 0) {
        const monthlySalary = estimateMonthlySalary(unpaidSalary, workYears);
        const doubleSalaryMonths = Math.min(workYears * 12 - 1, 11);
        const doubleSalary = Math.round(monthlySalary * doubleSalaryMonths * 0.5);
        
        if (doubleSalary > 0) {
            total += doubleSalary;
            breakdown.push({
                item: "未签劳动合同双倍工资",
                amount: doubleSalary,
                formula: `月工资 × ${doubleSalaryMonths}个月 × 50%`,
                description: `根据《劳动合同法》第82条，最多支持11个月双倍工资（预估支持50%）`
            });
        }
    }

    const winRateAdjustment = winRate / 100;
    const finalCompensation = Math.round(total * winRateAdjustment);
    
    breakdown.push({
        item: "胜诉概率调整",
        amount: Math.round(total * (1 - winRateAdjustment)),
        description: `考虑到胜诉概率 ${winRate}%，对预估金额进行调整`
    });

    return finalCompensation;
}

function estimateMonthlySalary(unpaidSalary, workYears) {
    if (unpaidSalary > 0) {
        return Math.round(unpaidSalary / Math.max(workYears * 12, 1));
    }
    return 5000;
}

function getWinRateLevel(winRate) {
    if (winRate >= 80) return { level: "高", color: "success", description: "证据充分，法律依据明确，胜诉可能性很大" };
    if (winRate >= 60) return { level: "较高", color: "warning", description: "有一定证据支持，但存在瑕疵，建议补充证据" };
    if (winRate >= 40) return { level: "一般", color: "warning", description: "证据不足或法律关系复杂，需要律师介入" };
    return { level: "低", color: "danger", description: "缺乏关键证据，建议先收集证据再考虑仲裁或诉讼" };
}

function getLegalBasis() {
    return [
        {
            name: "《中华人民共和国劳动合同法》",
            articles: [
                "第10条：建立劳动关系，应当订立书面劳动合同",
                "第46条：经济补偿的情形",
                "第47条：经济补偿的计算",
                "第82条：未订立书面劳动合同的法律责任",
                "第85条：未依法支付劳动报酬的法律责任"
            ]
        },
        {
            name: "《中华人民共和国劳动争议调解仲裁法》",
            articles: [
                "第6条：举证责任",
                "第27条：仲裁时效"
            ]
        },
        {
            name: "《最高人民法院关于审理劳动争议案件适用法律问题的解释（一）》",
            articles: [
                "第44条：因用人单位作出的开除、除名、辞退、解除劳动合同等决定而发生的劳动争议，用人单位负举证责任"
            ]
        }
    ];
}

module.exports = {
    calculateWinRate
};
