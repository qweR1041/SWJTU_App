const wait = (milliseconds: number) =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, milliseconds);
  });

/**
 * 演示阶段的服务适配层。
 * 后续接入学校系统时，只需在这里替换实现，页面无需改动。
 */
export const campusService = {
  async refreshCampusData(): Promise<{ refreshedAt: string }> {
    await wait(700);
    return { refreshedAt: new Date().toISOString() };
  },
};
