const express = require('express');
const cors = require('cors');
const path = require('path');
const laborEngine = require('./rules/laborEngine');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, '../client')));

app.post('/api/calculate', (req, res) => {
    try {
        const caseInfo = req.body;
        
        if (!validateInput(caseInfo)) {
            return res.status(400).json({
                success: false,
                error: '输入参数不合法，请检查后重试'
            });
        }
        
        const result = laborEngine.calculateWinRate(caseInfo);
        
        res.json({
            success: true,
            data: result
        });
    } catch (error) {
        console.error('计算出错:', error);
        res.status(500).json({
            success: false,
            error: '服务器内部错误，请稍后重试'
        });
    }
});

app.get('/api/health', (req, res) => {
    res.json({
        success: true,
        message: '劳动争议胜诉率预估服务运行正常',
        timestamp: new Date().toISOString()
    });
});

function validateInput(caseInfo) {
    const { workYears, hasContract, unpaidSalary, hasEvidence } = caseInfo;
    
    if (typeof workYears !== 'number' || workYears < 0 || workYears > 50) {
        return false;
    }
    
    if (typeof hasContract !== 'boolean') {
        return false;
    }
    
    if (typeof unpaidSalary !== 'number' || unpaidSalary < 0) {
        return false;
    }
    
    if (typeof hasEvidence !== 'boolean') {
        return false;
    }
    
    return true;
}

app.listen(PORT, () => {
    console.log(`========================================`);
    console.log(`劳动争议胜诉率预估服务已启动`);
    console.log(`服务地址: http://localhost:${PORT}`);
    console.log(`API 地址: http://localhost:${PORT}/api/calculate`);
    console.log(`========================================`);
});
