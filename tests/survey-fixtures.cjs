/* Synthetic coordinate declarations shared by the acceptance fixtures. */
const frame=Object.freeze({id:"TEST-FRAME",version:"1",horizontalCrs:"LOCAL_METRIC",horizontalDatum:"TEST-ORIGIN",
 horizontalUnit:"m",verticalKind:"LOCAL_BENCHMARK",verticalReference:"TEST-BM",verticalUnit:"m",
 axes:"EAST_NORTH_UP",northReference:"LOCAL_NORTH",surveyControlId:"TEST-CONTROL"});
const metric=Object.freeze({horizontalUnit:"m",verticalUnit:"m",sourceFrame:{id:frame.id,version:frame.version},
 uncertaintyUnit:"m",horizontalUncertaintyDefinition:"HORIZONTAL_RADIAL_STANDARD_UNCERTAINTY",
 verticalUncertaintyDefinition:"VERTICAL_STANDARD_UNCERTAINTY",observedAt:"2026-11-21T12:00:00Z"});
exports.frame=frame;exports.metric=metric;
