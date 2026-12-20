## Summary

<!-- What does this change and why? Link related issues with "Closes #123". -->

## Type of change

- [ ] Bug fix
- [ ] New or improved template
- [ ] Feature
- [ ] Documentation or translation
- [ ] Other

## Checklist

- [ ] `npm install` was run and the change was built locally
- [ ] `node scripts/build.mjs templates/<name>.d2 .d2-page/dev/<name>.html` passes for every changed template
- [ ] `node scripts/check.mjs .d2-page/dev/<name>.html` passes when the page UI or build pipeline changed
- [ ] Diagram text follows the language of the request; built-in templates and docs stay in English
- [ ] README translations (`README.zh-CN.md`, `README.ja.md`, `README.ko.md`) are updated when user-facing docs change
- [ ] No `.d2` source or generated HTML was committed by accident
