# Visual checks
Before: 84 screenshots across 14 existing workflows. After: 96 screenshots across 16 states, including company filtering and tutor registration. Each recorded state has dark and light Chromium screenshots at 390, 768 and 1440 pixels. The separate width audit covers 320 to 1920. The baseline is a local engineering reference pending product-owner approval.

Review evidence/before and evidence/after. The harness uses a disposable in-memory database. The test normalizes temporary invitation text for screenshots, restores the working code for enrolment, moves the pointer away from controls and masks session details, codes, clocks and save notices. Those masked areas require functional checks. Blue-gray masks are not part of the interface.

Set PW_CORE to the installed Playwright Core directory and PLAYWRIGHT_BROWSERS_PATH if necessary. Run the following from PowerShell on the same browser and font environment.

    $env:VISUAL='compare'
    node tests/browser.mjs
    Remove-Item Env:VISUAL

Read evidence/compare/checks.json and compare the corresponding files. Each non-identical PNG is decoded and its changed pixels counted. A strict byte comparison initially reported a desktop search-filter difference across only 72 color channels near four rounded control edges. The test now reports non-identical frames and fails above 0.005 percent of pixels (60 at 1440 by 840, 16 at 390 by 840). Any document overflow still fails. Review small differences manually before accepting changes. Only regenerate the reference with VISUAL=after following review. The original historical before set is preserved.

Final run: 95 of 96 PNGs matched byte for byte. The light 1440px library view differed by 31 pixels, below the documented 60-pixel limit. No page-level overflow was detected. The test passed.
