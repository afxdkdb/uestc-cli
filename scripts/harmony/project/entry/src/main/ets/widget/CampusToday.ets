@Entry
@Component
struct CampusToday {
  @LocalStorageProp('today') today: string = '详情已隐藏';
  @LocalStorageProp('date') date: string = '成电校园';
  @LocalStorageProp('syncHint') syncHint: string = '偏好 · 手机提醒与隐私';

  @Builder
  action(label: string, target: string) {
    Text(label).fontSize(13).fontColor('#5146B4').fontWeight(FontWeight.Medium)
      .layoutWeight(1).textAlign(TextAlign.Center).height(34)
      .borderRadius(12).backgroundColor('#EAFFFFFF')
      .onClick(() => {
        postCardAction(this, { action: 'router', abilityName: 'EntryAbility', params: { campusTarget: target } });
      })
  }

  build() {
    Column({ space: 8 }) {
      Row({ space: 6 }) {
        Image($r('app.media.campus')).width(18).height(18)
        Text(this.date).fontSize(13).fontColor('#5146B4').fontWeight(FontWeight.Medium)
        Blank()
        Text(this.syncHint).fontSize(11).fontColor('#526080').maxLines(1)
      }.width('100%')
      Text(this.today).fontColor('#1F2950').fontWeight(FontWeight.Bold)
        .width('100%').maxLines(1).minFontSize(12).maxFontSize(18).layoutWeight(1)
      Row({ space: 6 }) {
        this.action('日程', 'plan')
        this.action('自习室', 'room')
        this.action('待办', 'todos')
        this.action('考试', 'revision')
      }.width('100%')
    }.width('100%').height('100%').padding(14)
    .linearGradient({ angle: 135, colors: [['#ECEAFF', 0], ['#E6F9FA', 1]] })
  }
}
