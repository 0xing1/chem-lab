import { labData } from '../src/data/compose';
import { validateLabData } from '../src/data/validate';

export { validateLabData } from '../src/data/validate';

const report = validateLabData(labData);
console.log(`chapters ${report.chapters} chapter-topic links ${report.chapterTopicLinks} topics ${report.topics} equations ${report.equations} experiments ${report.experiments}`);
console.log(`rules ${report.rules} chapters with experiments ${report.coveredChapters} / ${report.chapters}`);
console.log(`equation coverage ${report.equationCoverage} / ${report.equations}`);
console.log(`curriculum audit unlinked topics ${report.curriculumAudit.topicsWithoutEntry} experiments without scenario ${report.curriculumAudit.experimentsWithoutScenario} unreferenced equations ${report.curriculumAudit.unreferencedEquations}`);
console.log(`curriculum audit cross-chapter experiment links ${report.curriculumAudit.crossChapterExperimentLinks}`);
console.log('data validation passed');
