<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# IR-000: SPDX 头

## 状态

待处理

## 意图

将 [[licensing-1](../packages/licensing.md#licensing-1)]、[[licensing-2](../packages/licensing.md#licensing-2)]、[[licensing-5](../packages/licensing.md#licensing-5)] 应用于适用范围内的文件，使用项目自己的头部格式 [[licensing-9](../packages/licensing.md#licensing-9)]。

## 交付项

- [ ] [`packages/licensing.md`](../packages/licensing.md) 的 `licensing-9` 注明项目的版权持有人。如有许可证，也注明该许可证
- [ ] 为适用范围内缺少 SPDX 头的文件添加这些头

## 任务

1. 依据 [[licensing-7](../packages/licensing.md#licensing-7)] 查找项目的许可证文件，依据 [[licensing-6](../packages/licensing.md#licensing-6)] 确定适用范围内的文件。

2. 确认 `licensing-9` 中的版权持有人。若项目有许可证但其 SPDX 标识符不明确，请向项目所有者确认。若项目没有许可证，保留 `<license>` 占位符。不得根据模板文件的头部推断项目的许可证。

3. 使用文件原生的注释语法，在每个文件的第一个注释块（如有 shebang，则在其后）中添加所需的 SPDX 行。项目文件没有许可证时，省略许可证行。

## 验证

- 文件头中没有占位符。
- [[licensing-3](../packages/licensing.md#licensing-3)]、[[licensing-4](../packages/licensing.md#licensing-4)] 在所有适用范围内的文件上通过验证。
