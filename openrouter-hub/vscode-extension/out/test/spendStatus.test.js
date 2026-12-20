"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
const assert = __importStar(require("node:assert/strict"));
const node_test_1 = require("node:test");
const spendStatus_1 = require("../spendStatus");
(0, node_test_1.describe)('spend guard status formatter', () => {
    (0, node_test_1.it)('computes normal, warning, and critical alert thresholds accurately', () => {
        assert.equal((0, spendStatus_1.computeSpendAlertState)(1.42, 5.0, 80, 100), 'normal');
        assert.equal((0, spendStatus_1.computeSpendAlertState)(3.99, 5.0, 80, 100), 'normal');
        assert.equal((0, spendStatus_1.computeSpendAlertState)(4.0, 5.0, 80, 100), 'warning');
        assert.equal((0, spendStatus_1.computeSpendAlertState)(4.99, 5.0, 80, 100), 'warning');
        assert.equal((0, spendStatus_1.computeSpendAlertState)(5.0, 5.0, 80, 100), 'critical');
        assert.equal((0, spendStatus_1.computeSpendAlertState)(6.2, 5.0, 80, 100), 'critical');
        assert.equal((0, spendStatus_1.computeSpendAlertState)(10.0, 0, 80, 100), 'normal');
    });
    (0, node_test_1.it)('formats status bar text with icon and state suffix', () => {
        assert.equal((0, spendStatus_1.formatSpendStatusBarText)(1.42, 5.0, 'normal'), '$(shield) $1.42 / $5.00');
        assert.equal((0, spendStatus_1.formatSpendStatusBarText)(4.2, 5.0, 'warning'), '$(warning) $4.20 / $5.00');
        assert.equal((0, spendStatus_1.formatSpendStatusBarText)(5.1, 5.0, 'critical'), '$(error) $5.10 / $5.00 (downgraded)');
        assert.equal((0, spendStatus_1.formatSpendStatusBarText)(4.2, 5.0, 'warning', true), '$(warning) $4.20 / $5.00 (snoozed)');
    });
    (0, node_test_1.it)('sorts per-model spend breakdown descending with accurate percentage share', () => {
        const rows = (0, spendStatus_1.formatPerModelBreakdown)({
            'openai/gpt-4o-mini': 0.25,
            'anthropic/claude-3.7-sonnet': 0.75,
            'zero/model': 0,
        });
        assert.equal(rows.length, 2);
        assert.equal(rows[0].model, 'anthropic/claude-3.7-sonnet');
        assert.equal(rows[0].sharePct, 75);
        assert.equal(rows[1].model, 'openai/gpt-4o-mini');
        assert.equal(rows[1].sharePct, 25);
    });
});
//# sourceMappingURL=spendStatus.test.js.map