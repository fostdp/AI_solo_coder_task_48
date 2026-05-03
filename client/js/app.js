
const API_BASE_URL = 'http://localhost:3000';

document.addEventListener('DOMContentLoaded', function() {
    const currentPage = window.location.pathname;
    
    if (currentPage.includes('index.html') || currentPage === '/' || currentPage === '') {
        initIndexPage();
    } else if (currentPage.includes('result.html')) {
        initResultPage();
    }
});

function initIndexPage() {
    const form = document.getElementById('caseForm');
    const radioOptions = document.querySelectorAll('.radio-option');
    
    radioOptions.forEach(option => {
        option.addEventListener('click', function() {
            const input = this.querySelector('input[type="radio"]');
            if (input) {
                input.checked = true;
                
                const groupName = input.name;
                const siblings = document.querySelectorAll(`input[name="${groupName}"]`);
                siblings.forEach(sib => {
                    sib.closest('.radio-option').classList.remove('selected');
                });
                
                this.classList.add('selected');
            }
        });
    });

    form.addEventListener('submit', async function(e) {
        e.preventDefault();
        
        hideError();
        hideWarning();
        
        const formData = collectFormData();
        
        if (!validateFormData(formData)) {
            return;
        }
        
        showLoading(true);
        
        try {
            const result = await calculateWinRate(formData);
            
            saveToHistory(formData, result);
            
            sessionStorage.setItem('caseData', JSON.stringify(result));
            sessionStorage.setItem('caseInput', JSON.stringify(formData));
            
            window.location.href = 'result.html';
        } catch (error) {
            console.error('计算出错:', error);
            showError('计算过程中出现错误，请稍后重试');
        } finally {
            showLoading(false);
        }
    });
}

function initResultPage() {
    const resultData = sessionStorage.getItem('caseData');
    const caseInput = sessionStorage.getItem('caseInput');
    
    if (!resultData) {
        window.location.href = 'index.html';
        return;
    }
    
    const result = JSON.parse(resultData);
    const input = caseInput ? JSON.parse(caseInput) : null;
    
    renderResult(result);
    renderFactors(result.factors);
    renderCompensationBreakdown(result.compensationBreakdown);
    renderLegalBasis(result.legalBasis);
    
    animateProgressBar(result.winRate);
    
    if (input) {
        findAndRenderSimilarCases(input);
    }
}

function findAndRenderSimilarCases(currentInput) {
    const similarSection = document.getElementById('similarCasesSection');
    const similarList = document.getElementById('similarCasesList');
    const noSimilarCases = document.getElementById('noSimilarCases');
    
    if (!similarSection || !similarList) {
        return;
    }
    
    similarSection.classList.remove('hidden');
    
    const allHistory = getHistory();
    
    const historyForMatching = allHistory.slice(1);
    
    if (historyForMatching.length === 0) {
        similarList.classList.add('hidden');
        if (noSimilarCases) {
            noSimilarCases.classList.remove('hidden');
        }
        return;
    }
    
    const similarCases = findSimilarCases(currentInput, historyForMatching, 3);
    
    if (similarCases.length === 0) {
        similarList.classList.add('hidden');
        if (noSimilarCases) {
            noSimilarCases.classList.remove('hidden');
        }
        return;
    }
    
    if (noSimilarCases) {
        noSimilarCases.classList.add('hidden');
    }
    similarList.classList.remove('hidden');
    
    renderSimilarCases(similarCases);
}

function renderSimilarCases(cases) {
    const list = document.getElementById('similarCasesList');
    if (!list) return;
    
    list.innerHTML = '';
    
    cases.forEach((item, index) => {
        const li = document.createElement('li');
        li.className = 'similar-case-item';
        
        const similarityInfo = formatSimilarity(item.similarity);
        const hasContractText = item.input.hasContract ? '有合同' : '无合同';
        const hasEvidenceText = item.input.hasEvidence ? '有证据' : '无证据';
        
        const keywordsHtml = (item.matchedKeywords || []).map(kw => {
            let tagClass = '';
            if (kw.includes('有') || kw.includes('充分') || kw.includes('长')) {
                tagClass = 'positive';
            } else if (kw.includes('无') || kw.includes('缺乏') || kw.includes('薄弱') || kw.includes('短')) {
                tagClass = 'negative';
            }
            return `<span class="keyword-tag ${tagClass}">${kw}</span>`;
        }).join('');
        
        li.innerHTML = `
            <div class="similar-case-header">
                <div class="similar-case-meta">
                    <span>📅 ${formatDate(item.timestamp)}</span>
                    <span>📄 ${hasContractText}</span>
                    <span>🔍 ${hasEvidenceText}</span>
                    <span>⏱️ 工作${item.input.workYears}年</span>
                    <span>💰 欠薪¥${item.input.unpaidSalary.toLocaleString('zh-CN')}</span>
                </div>
                <div class="similarity-badge ${similarityInfo.class}">
                    <span>相似度</span>
                    <span class="similarity-value">${item.similarity}%</span>
                    <span>(${similarityInfo.label})</span>
                </div>
            </div>
            <div class="similar-case-details">
                <div class="similar-case-result">
                    <div class="similar-case-result-info">
                        <span class="win-rate">胜诉率: ${item.result.winRate}%</span>
                        <span class="compensation">预估赔偿: ¥${item.result.estimatedCompensation.toLocaleString('zh-CN')}</span>
                    </div>
                </div>
                <div class="similar-case-keywords">
                    <span style="font-size: 0.85rem; color: #666; margin-right: 8px;">关键词标签:</span>
                    ${keywordsHtml}
                </div>
            </div>
        `;
        
        li.addEventListener('click', function() {
            const detail = getHistoryDetail(item);
            sessionStorage.setItem('caseData', JSON.stringify(detail));
            sessionStorage.setItem('caseInput', JSON.stringify(item.input));
            window.location.href = 'result.html';
        });
        
        list.appendChild(li);
    });
}

function collectFormData() {
    const workYears = parseFloat(document.getElementById('workYears').value) || 0;
    const hasContract = document.querySelector('input[name="hasContract"]:checked')?.value === 'true';
    const unpaidSalary = parseFloat(document.getElementById('unpaidSalary').value) || 0;
    const hasEvidence = document.querySelector('input[name="hasEvidence"]:checked')?.value === 'true';
    
    return {
        workYears,
        hasContract,
        unpaidSalary,
        hasEvidence
    };
}

function validateFormData(data) {
    const { workYears, hasContract, unpaidSalary, hasEvidence } = data;
    
    if (workYears < 0 || workYears > 50) {
        showError('工作年限必须在0-50年之间');
        return false;
    }
    
    if (unpaidSalary < 0) {
        showError('欠薪金额不能为负数');
        return false;
    }
    
    if (unpaidSalary === 0) {
        showWarning('注意：您输入的欠薪金额为0，系统将仅分析经济补偿金等其他赔偿项目');
    }
    
    return true;
}

function showWarning(message) {
    const warningDiv = document.getElementById('warningMessage');
    if (warningDiv) {
        warningDiv.textContent = message;
        warningDiv.classList.remove('hidden');
    }
}

function hideWarning() {
    const warningDiv = document.getElementById('warningMessage');
    if (warningDiv) {
        warningDiv.classList.add('hidden');
    }
}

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

function renderResult(result) {
    document.getElementById('winRateValue').textContent = `${result.winRate}%`;
    
    const levelBadge = document.getElementById('winRateLevel');
    levelBadge.textContent = `胜诉率：${result.winRateLevel.level}`;
    levelBadge.className = 'level-badge';
    
    if (result.winRateLevel.level === '高') {
        levelBadge.classList.add('high');
    } else if (result.winRateLevel.level === '低') {
        levelBadge.classList.add('low');
    } else {
        levelBadge.classList.add('medium');
    }
    
    document.getElementById('winRateDescription').textContent = result.winRateLevel.description;
    document.getElementById('compensationValue').textContent = formatCurrency(result.estimatedCompensation);
}

function renderFactors(factors) {
    const list = document.getElementById('factorsList');
    list.innerHTML = '';
    
    const weightExplanation = document.getElementById('weightExplanation');
    if (weightExplanation && factors.length > 0) {
        weightExplanation.classList.remove('hidden');
    }
    
    factors.forEach(factor => {
        const li = document.createElement('li');
        li.className = `factor-item ${factor.positive ? 'positive' : 'negative'}`;
        
        const weightBar = factor.weightPercentage > 0 ? `
            <div class="weight-bar-container">
                <div class="weight-bar-label">权重占比: ${factor.weightPercentage}%</div>
                <div class="weight-bar-bg">
                    <div class="weight-bar-fill" style="width: ${factor.weightPercentage}%"></div>
                </div>
            </div>
        ` : '';
        
        li.innerHTML = `
            <div class="factor-icon">${factor.positive ? '✓' : '✗'}</div>
            <div class="factor-content">
                <div class="factor-header">
                    <span class="factor-name">${factor.name}</span>
                    <span class="factor-impact ${factor.positive ? 'positive' : 'negative'}">${factor.impact}</span>
                </div>
                <p class="factor-desc">${factor.description}</p>
                ${weightBar}
            </div>
        `;
        
        list.appendChild(li);
    });
}

function renderCompensationBreakdown(breakdown) {
    const list = document.getElementById('compensationList');
    list.innerHTML = '';
    
    breakdown.forEach(item => {
        const li = document.createElement('li');
        li.className = 'breakdown-item';
        
        let formulaHtml = item.formula ? `<div class="breakdown-formula">${item.formula}</div>` : '';
        
        li.innerHTML = `
            <div class="breakdown-info">
                <div class="breakdown-name">${item.item}</div>
                ${formulaHtml}
                <div class="breakdown-formula">${item.description}</div>
            </div>
            <div class="breakdown-amount">${formatCurrency(item.amount)}</div>
        `;
        
        list.appendChild(li);
    });
}

function renderLegalBasis(legalBasis) {
    const container = document.getElementById('legalBasisList');
    container.innerHTML = '';
    
    legalBasis.forEach(item => {
        const div = document.createElement('div');
        div.className = 'legal-item';
        
        const articlesHtml = item.articles.map(article => `<li>${article}</li>`).join('');
        
        div.innerHTML = `
            <div class="legal-name">📖 ${item.name}</div>
            <ul class="legal-articles">${articlesHtml}</ul>
        `;
        
        container.appendChild(div);
    });
}

function animateProgressBar(targetRate) {
    setTimeout(() => {
        const progressFill = document.getElementById('progressFill');
        progressFill.style.width = `${targetRate}%`;
    }, 100);
}

function formatCurrency(amount) {
    if (amount >= 0) {
        return `¥${amount.toLocaleString('zh-CN')}`;
    } else {
        return `-¥${Math.abs(amount).toLocaleString('zh-CN')}`;
    }
}

function showLoading(show) {
    const loading = document.getElementById('loading');
    const form = document.getElementById('caseForm');
    
    if (show) {
        loading.classList.remove('hidden');
        form.style.display = 'none';
    } else {
        loading.classList.add('hidden');
        form.style.display = 'block';
    }
}

function showError(message) {
    const errorDiv = document.getElementById('errorMessage');
    errorDiv.textContent = message;
    errorDiv.classList.remove('hidden');
}

function hideError() {
    const errorDiv = document.getElementById('errorMessage');
    errorDiv.classList.add('hidden');
}

async function callAPI(endpoint, method = 'GET', data = null) {
    const options = {
        method,
        headers: {
            'Content-Type': 'application/json'
        }
    };
    
    if (data && method !== 'GET') {
        options.body = JSON.stringify(data);
    }
    
    try {
        const response = await fetch(`${API_BASE_URL}${endpoint}`, options);
        
        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }
        
        return await response.json();
    } catch (error) {
        console.error('API调用失败:', error);
        throw error;
    }
}

const HISTORY_STORAGE_KEY = 'labor_dispute_history';
const ITEMS_PER_PAGE = 5;

function saveToHistory(caseInput, result) {
    const history = getHistory();
    
    const record = {
        id: Date.now(),
        timestamp: new Date().toISOString(),
        input: caseInput,
        result: {
            winRate: result.winRate,
            winRateLevel: result.winRateLevel,
            estimatedCompensation: result.estimatedCompensation
        },
        description: generateCaseDescription(caseInput),
        keywords: extractKeywords(caseInput)
    };
    
    history.unshift(record);
    
    if (history.length > 100) {
        history = history.slice(0, 100);
    }
    
    try {
        localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(history));
    } catch (e) {
        console.warn('无法保存到localStorage:', e);
    }
}

function getHistory() {
    try {
        const data = localStorage.getItem(HISTORY_STORAGE_KEY);
        return data ? JSON.parse(data) : [];
    } catch (e) {
        console.warn('无法读取localStorage:', e);
        return [];
    }
}

function clearHistory() {
    try {
        localStorage.removeItem(HISTORY_STORAGE_KEY);
    } catch (e) {
        console.warn('无法清除localStorage:', e);
    }
}

function formatDate(isoString) {
    const date = new Date(isoString);
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    const hours = String(date.getHours()).padStart(2, '0');
    const minutes = String(date.getMinutes()).padStart(2, '0');
    return `${year}-${month}-${day} ${hours}:${minutes}`;
}

function getWinRateLevelClass(level) {
    if (level === '高') return 'high';
    if (level === '低') return 'low';
    return 'medium';
}

let currentPage = 1;
let currentHistory = [];

function initHistoryPage() {
    currentHistory = getHistory();
    currentPage = 1;
    
    renderHistoryPage();
    
    const clearBtn = document.getElementById('clearHistoryBtn');
    if (clearBtn) {
        clearBtn.addEventListener('click', function() {
            if (confirm('确定要清空所有历史记录吗？此操作不可恢复。')) {
                clearHistory();
                currentHistory = [];
                currentPage = 1;
                renderHistoryPage();
            }
        });
    }
    
    const prevBtn = document.getElementById('prevBtn');
    const nextBtn = document.getElementById('nextBtn');
    
    if (prevBtn) {
        prevBtn.addEventListener('click', function() {
            if (currentPage > 1) {
                currentPage--;
                renderHistoryPage();
            }
        });
    }
    
    if (nextBtn) {
        nextBtn.addEventListener('click', function() {
            const totalPages = Math.ceil(currentHistory.length / ITEMS_PER_PAGE);
            if (currentPage < totalPages) {
                currentPage++;
                renderHistoryPage();
            }
        });
    }
}

function renderHistoryPage() {
    const totalCountEl = document.getElementById('totalCount');
    const emptyHistory = document.getElementById('emptyHistory');
    const historyContent = document.getElementById('historyContent');
    const historyList = document.getElementById('historyList');
    const paginationInfo = document.getElementById('paginationInfo');
    const prevBtn = document.getElementById('prevBtn');
    const nextBtn = document.getElementById('nextBtn');
    
    if (totalCountEl) {
        totalCountEl.textContent = `共 ${currentHistory.length} 条记录`;
    }
    
    if (currentHistory.length === 0) {
        if (emptyHistory) emptyHistory.classList.remove('hidden');
        if (historyContent) historyContent.classList.add('hidden');
        return;
    }
    
    if (emptyHistory) emptyHistory.classList.add('hidden');
    if (historyContent) historyContent.classList.remove('hidden');
    
    const totalPages = Math.ceil(currentHistory.length / ITEMS_PER_PAGE);
    const startIndex = (currentPage - 1) * ITEMS_PER_PAGE;
    const endIndex = startIndex + ITEMS_PER_PAGE;
    const pageItems = currentHistory.slice(startIndex, endIndex);
    
    if (historyList) {
        historyList.innerHTML = '';
        
        pageItems.forEach(item => {
            const li = document.createElement('li');
            li.className = 'history-item';
            
            const hasContractText = item.input.hasContract ? '有合同' : '无合同';
            const hasEvidenceText = item.input.hasEvidence ? '有证据' : '无证据';
            const levelClass = getWinRateLevelClass(item.result.winRateLevel.level);
            
            li.innerHTML = `
                <div class="history-item-info">
                    <div class="history-item-meta">
                        <span>📅 ${formatDate(item.timestamp)}</span>
                        <span>⏱️ 工作${item.input.workYears}年</span>
                        <span>📄 ${hasContractText}</span>
                        <span>🔍 ${hasEvidenceText}</span>
                        <span>💰 欠薪¥${item.input.unpaidSalary.toLocaleString('zh-CN')}</span>
                    </div>
                    <div class="history-win-rate ${levelClass}">
                        ${item.result.winRate}%
                    </div>
                </div>
            `;
            
            li.addEventListener('click', function() {
                sessionStorage.setItem('caseData', JSON.stringify(getHistoryDetail(item)));
                sessionStorage.setItem('caseInput', JSON.stringify(item.input));
                window.location.href = 'result.html';
            });
            
            historyList.appendChild(li);
        });
    }
    
    if (paginationInfo) {
        paginationInfo.textContent = `第 ${currentPage} 页 / 共 ${totalPages} 页`;
    }
    
    if (prevBtn) {
        prevBtn.disabled = currentPage <= 1;
    }
    
    if (nextBtn) {
        nextBtn.disabled = currentPage >= totalPages;
    }
}

function getHistoryDetail(item) {
    const tempResult = calculateWinRate(item.input);
    return tempResult;
}

function generateCaseDescription(caseInput) {
    const { workYears, hasContract, unpaidSalary, hasEvidence } = caseInput;
    const parts = [];
    
    parts.push(`工作年限${workYears}年`);
    
    if (hasContract) {
        parts.push('有劳动合同');
    } else {
        parts.push('无劳动合同');
    }
    
    if (unpaidSalary > 0) {
        parts.push(`欠薪金额${unpaidSalary}元`);
    } else {
        parts.push('无欠薪');
    }
    
    if (hasEvidence) {
        parts.push('有充分证据');
    } else {
        parts.push('缺乏证据');
    }
    
    if (workYears >= 5) {
        parts.push('长工龄');
    } else {
        parts.push('短工龄');
    }
    
    if (unpaidSalary >= 30000) {
        parts.push('高额欠薪');
    } else if (unpaidSalary > 0) {
        parts.push('低额欠薪');
    }
    
    return parts.join(' ');
}

function extractKeywords(caseInput) {
    const { workYears, hasContract, unpaidSalary, hasEvidence } = caseInput;
    const keywords = [];
    
    if (hasContract) {
        keywords.push('有合同');
    } else {
        keywords.push('无合同');
    }
    
    if (hasEvidence) {
        keywords.push('有证据');
    } else {
        keywords.push('无证据');
    }
    
    if (workYears >= 5) {
        keywords.push('长工龄');
    } else if (workYears >= 1) {
        keywords.push('中工龄');
    } else {
        keywords.push('短工龄');
    }
    
    if (unpaidSalary >= 50000) {
        keywords.push('高额欠薪');
    } else if (unpaidSalary >= 10000) {
        keywords.push('中额欠薪');
    } else if (unpaidSalary > 0) {
        keywords.push('低额欠薪');
    } else {
        keywords.push('无欠薪');
    }
    
    if (!hasContract && !hasEvidence) {
        keywords.push('证据薄弱');
    }
    
    if (hasContract && hasEvidence) {
        keywords.push('证据充分');
    }
    
    return keywords;
}

function tokenize(text) {
    const stopWords = ['的', '了', '是', '在', '有', '和', '与', '或', '等', '这', '那', '为', '以', '及'];
    const tokens = text.split(/[\s，。；、！？：""''（）【】\d+\.?\d*]+/).filter(token => {
        return token.length > 0 && !stopWords.includes(token);
    });
    return tokens;
}

function getWordFrequency(tokens) {
    const freq = {};
    tokens.forEach(token => {
        freq[token] = (freq[token] || 0) + 1;
    });
    return freq;
}

function getAllVocab(docs) {
    const vocab = new Set();
    docs.forEach(doc => {
        const tokens = tokenize(doc);
        tokens.forEach(token => vocab.add(token));
    });
    return Array.from(vocab);
}

function calculateTF(wordFreq, vocab) {
    const totalWords = Object.values(wordFreq).reduce((sum, count) => sum + count, 0);
    const tf = {};
    vocab.forEach(word => {
        tf[word] = totalWords > 0 ? (wordFreq[word] || 0) / totalWords : 0;
    });
    return tf;
}

function calculateIDF(docs, vocab) {
    const idf = {};
    const totalDocs = docs.length;
    
    vocab.forEach(word => {
        let docsWithWord = 0;
        docs.forEach(doc => {
            const tokens = tokenize(doc);
            if (tokens.includes(word)) {
                docsWithWord++;
            }
        });
        idf[word] = Math.log((totalDocs + 1) / (docsWithWord + 1)) + 1;
    });
    
    return idf;
}

function calculateTFIDF(tf, idf, vocab) {
    const tfidf = {};
    vocab.forEach(word => {
        tfidf[word] = (tf[word] || 0) * (idf[word] || 0);
    });
    return tfidf;
}

function vectorize(tfidf, vocab) {
    return vocab.map(word => tfidf[word] || 0);
}

function cosineSimilarity(vec1, vec2) {
    if (vec1.length !== vec2.length) return 0;
    
    let dotProduct = 0;
    let magnitude1 = 0;
    let magnitude2 = 0;
    
    for (let i = 0; i < vec1.length; i++) {
        dotProduct += vec1[i] * vec2[i];
        magnitude1 += vec1[i] * vec1[i];
        magnitude2 += vec2[i] * vec2[i];
    }
    
    magnitude1 = Math.sqrt(magnitude1);
    magnitude2 = Math.sqrt(magnitude2);
    
    if (magnitude1 === 0 || magnitude2 === 0) return 0;
    
    return dotProduct / (magnitude1 * magnitude2);
}

function keywordMatchScore(keywords1, keywords2) {
    if (keywords1.length === 0 || keywords2.length === 0) return 0;
    
    let matches = 0;
    keywords1.forEach(kw => {
        if (keywords2.includes(kw)) {
            matches++;
        }
    });
    
    const union = new Set([...keywords1, ...keywords2]).size;
    return union > 0 ? matches / union : 0;
}

function findSimilarCases(currentCaseInput, history, topN = 3) {
    if (!history || history.length === 0) {
        return [];
    }
    
    const currentDesc = generateCaseDescription(currentCaseInput);
    const currentKeywords = extractKeywords(currentCaseInput);
    
    const docs = [currentDesc, ...history.map(h => h.description || generateCaseDescription(h.input))];
    const vocab = getAllVocab(docs);
    const idf = calculateIDF(docs, vocab);
    
    const currentTokens = tokenize(currentDesc);
    const currentFreq = getWordFrequency(currentTokens);
    const currentTF = calculateTF(currentFreq, vocab);
    const currentTFIDF = calculateTFIDF(currentTF, idf, vocab);
    const currentVec = vectorize(currentTFIDF, vocab);
    
    const matches = [];
    
    history.forEach(h => {
        const historyDesc = h.description || generateCaseDescription(h.input);
        const historyKeywords = h.keywords || extractKeywords(h.input);
        
        const historyTokens = tokenize(historyDesc);
        const historyFreq = getWordFrequency(historyTokens);
        const historyTF = calculateTF(historyFreq, vocab);
        const historyTFIDF = calculateTFIDF(historyTF, idf, vocab);
        const historyVec = vectorize(historyTFIDF, vocab);
        
        const textSimilarity = cosineSimilarity(currentVec, historyVec);
        const keywordScore = keywordMatchScore(currentKeywords, historyKeywords);
        
        const combinedScore = textSimilarity * 0.6 + keywordScore * 0.4;
        
        matches.push({
            ...h,
            textSimilarity: Math.round(textSimilarity * 100),
            keywordScore: Math.round(keywordScore * 100),
            similarity: Math.round(combinedScore * 100),
            matchedKeywords: historyKeywords
        });
    });
    
    matches.sort((a, b) => b.similarity - a.similarity);
    
    return matches.slice(0, topN);
}

function formatSimilarity(similarity) {
    if (similarity >= 80) return { label: '高度相似', class: 'high' };
    if (similarity >= 50) return { label: '中度相似', class: 'medium' };
    return { label: '低度相似', class: 'low' };
}
