import { labData } from '../src/data/compose';
import { auditCurriculum } from '../src/domain/curriculum-audit';

const report = auditCurriculum(labData);

console.log(`topics ${report.stats.topics} launch ${report.stats.topicsWithLaunch} experiment ${report.stats.topicsWithExperiment}`);
console.log(`unlinked topics ${report.stats.topicsWithoutEntry} experiments without scenario ${report.stats.experimentsWithoutScenario}`);
console.log(`unreferenced equations ${report.stats.unreferencedEquations} cross-chapter experiment links ${report.stats.crossChapterExperimentLinks}`);
console.log(`curriculum audit errors ${report.errors.length} warnings ${report.warnings.length}`);

for (const finding of report.errors) console.error(`[error] ${finding.code} ${finding.path} ${finding.message}`);
for (const finding of report.warnings) console.warn(`[warning] ${finding.code} ${finding.path} ${finding.message}`);

if (report.errors.length > 0) process.exitCode = 1;
