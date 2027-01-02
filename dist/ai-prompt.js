// Keep this usable even when the assistant cannot open a website.
export const AI_PROMPT = `请把我的 Edexcel IAL 数学整卷记录整理成 Pure Practice 预填链接。每套卷给一个可点击的 Markdown 链接，再给一行可复制的 ai=… 文本备用。示例（仅示范格式）：
https://wk2026.cn/analysis.html#ai=P2-2024-6-base&score=72&loss=2:1,7:2&time=61&check=14
ai=单元-年份-月份-卷别。单元 P1/P2/P3/P4/M1/S1，月份不补零，主卷或国际卷取 base，中国区取 A，R 卷取 R。score 是原始分（满分 75），loss=题号:扣分 用半角逗号分隔，其余题按满分。也可用 marks=逐题实得分（按题号从 1 开始，用半角逗号列全）代替 loss。满分只需 ai 和 score=75。卷别、扣分分布不明确或分数矛盾先问我，不猜。
可选 time=做题分钟、check=检查分钟（需 time）、date=YYYY-MM-DD（省略为今天）、note=整卷复盘、q1=第1题备注。文本值用 UTF-8 百分号编码。私人备注和长文本只放在粘贴版。不要索要登录信息，也不要代我保存。可联网时查 https://wk2026.cn/ai.html 和 https://wk2026.cn/ai-papers.json 。
我的记录：
`;
