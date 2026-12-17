# 个人英语学习站

[English](README.md) · [来源与致谢](THIRD_PARTY.md)

一个浏览器本地英语学习工作台。本公开版提取了最新版学习站中的背词记录、从句分析、口语对话、听写跟读对齐核心，并提供独立中英文界面及来源清晰的词汇资料。

![公开版学习界面演示图](docs/preview.png)

## 功能

- 内置基础词汇 1,504 条、扩展词汇 5,406 条，提供中文释义及可用音标，支持搜索、遮挡释义、标记掌握状态与进度备份。
- 导入本地 JSON 学习资料，练习阅读与选择题，附自编示例。
- 播放本地音频，依据词级编辑距离比对听写或跟读转写。
- 使用 Compromise 词性标注与本地规则分析英文从句。
- 与本地规则对话伙伴进行英语口语表达练习。
- 写作草稿本地保存，统计词数、句数、平均句长及词汇多样性。

## 快速开始

安装 Node.js 20 或更新版本，在项目目录运行。

```sh
npm run build
python -m http.server 4190 --bind 127.0.0.1 --directory dist
```

打开 http://127.0.0.1:4190/。无需后端服务或 API 密钥。仓库附有 Vercel 配置，构建命令为 `npm run build`，输出目录为 `dist`。

## 资料与隐私

内置词汇来自开放词典 ECDICT，详细来源、许可与历史书籍出处见[来源说明](THIRD_PARTY.md)和[ECDICT 许可](licenses/ECDICT-LICENSE.txt)。

资料导入格式见 [JSON Schema](schema/study-pack.schema.json)，可下载[自编样例](data/example.json)。本地导入的题目、阅读、音频及参考文本仅在浏览器中处理，复习记录与写作草稿存储于 localStorage。清除站点数据可能丢失进度，请自行导出背词记录备份。

公开版没有历年考试真题、教材原文件、私人课程录音及个人学习记录，已移除独立考研模块。口语对话使用本地规则，从句与写作计算结果供练习参考。

## 项目结构

| 路径 | 用途 |
| --- | --- |
| `src/app.js` | 中英双语界面、安全渲染与本地导入 |
| `src/vocab-recite-api.js` | 背词状态与进度备份 |
| `src/study-core.js` | 文本处理、对齐和草稿存储 |
| `src/clause-core.js` | 从句识别 |
| `src/speaking-engine.js` | 本地对话引擎 |
| `data/` | 开放词典子集与自编学习样例 |
| `vendor/compromise/` | 本地词性标注库及开源许可 |
| `scripts/build.mjs` | 公开版固定构建名单 |

运行 `npm test` 可执行自动化测试。

## 致谢

第三方开源项目、数据出处和历史设计参考见[来源与致谢](THIRD_PARTY.md)，各项目及数据遵循对应许可。
