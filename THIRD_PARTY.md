# Sources and acknowledgements · 来源与致谢

## Included data and code · 随仓库发布

| Source / 来源 | Contribution / 用途 | License / 许可 |
| --- | --- | --- |
| [skywind3000/ECDICT](https://github.com/skywind3000/ECDICT) | English words, Chinese meanings and phonetics / 英语词汇、中文释义和音标 | [MIT](licenses/ECDICT-LICENSE.txt) |
| [spencermountain/compromise](https://github.com/spencermountain/compromise) v14.20.0 | Local tokenization and part-of-speech tagging / 本地分词和词性标注 | [MIT](vendor/compromise/LICENSE) |
| Original example / 本项目自编 | `data/example.json`, short reading exercise and two vocabulary entries / 自编短文练习和词条 | Original project content / 项目原创 |

Both built-in decks were prepared from the locally generated ECDICT college-English tag exports, with the custom supplementary term list excluded from the core deck. They have been renamed as general-purpose collections and do not represent an official exam word list or a commercial textbook edition. The data format has been reduced to word, meaning and phonetic fields. The original ECDICT license is included.

内置词库由 ECDICT 开源词典的大学英语词汇标签导出，基础词库过滤了私人补充词条涉及的所有词，两个词库以通用英语词库命名。它们没有使用商业教材单元顺序，不代表任何考试的官方词表。数据简化为单词、释义与音标三个字段，并保留 ECDICT 原许可证。

## Book and resource provenance · 历史书籍及资料出处

The original personal site used additional materials. They are listed here for transparency; the files and their derived book-specific collections are excluded from this public edition.

| Historical source / 历史来源 | Public edition / 公开版处理 |
| --- | --- |
| 《零基础词汇讲义 Level 1–2》 | Bibliographic title available, publisher and redistribution terms unverified. No book-derived data included. / 仅确认讲义名称，出版者及转载许可待核实，未收录讲义词表。 |
| 《2025 恋练有词考研英语词汇》, via [blueweiwei/wordbook-llyc](https://github.com/blueweiwei/wordbook-llyc) | No book-specific word order or commercial book content; removed with the postgraduate section. / 原站曾参考该项目词头和单元顺序，公开版随考研模块移除。 |
| [2ndLA/english-phrases](https://github.com/2ndLA/english-phrases) | Previous phrase-list reference. No cached third-party dictionary translations included. / 原站短语清单来源，未收录相关词表和第三方词典缓存。 |
| [KyleBing/english-vocabulary](https://github.com/KyleBing/english-vocabulary) | Historical collocation source. No locally cached examples or book-specific data included. / 原站固定搭配库来源，未收录本机缓存例句及教材资料。 |

## Historical design references · 原站设计参考

These projects informed the original site's practice workflows and visual design. This list records the references found in its development documentation; it does not imply direct source-code reuse or affiliation. / 以下为原站开发文档记录的设计参考，并不意味着直接复制源码或存在官方关联。

- [yin-yizhen/SpeakHub](https://github.com/yin-yizhen/SpeakHub) — speaking tasks and review workflows / 口语任务组织与复盘。
- [EthanLyu30/spoken](https://github.com/EthanLyu30/spoken) — situational dialogue / 情景对话。
- [luyou666/english-speaking-coach](https://github.com/luyou666/english-speaking-coach) — gradual feedback and light correction / 分级反馈、轻纠错与单任务练习。
- [Luxshan2000/ielts-prep](https://github.com/Luxshan2000/ielts-prep) — speaking practice structure / 口语训练结构。
- [anticipate218/EchoMentor](https://github.com/anticipate218/EchoMentor) — displaying translations and corrections / 对话翻译与纠错呈现。
- [xiaochong/hi-kid-fun](https://github.com/xiaochong/hi-kid-fun) — scenario state and speech pipelines / 场景状态与语音管线。
- [huangshiyu13/webtemplate](https://github.com/huangshiyu13/webtemplate) — card layout and typography / 卡片、分隔线与排版。
- [Echo1LZJY/echo-kaoyan-english-skill](https://github.com/Echo1LZJY/echo-kaoyan-english-skill) — historical feedback design for the removed postgraduate module / 已移除考研模块的历史反馈设计参考。

Those upstream projects remain governed by their own terms. / 第三方项目遵循各自许可。
