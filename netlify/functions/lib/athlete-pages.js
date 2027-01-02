/* Every game plan page on inhomerecruiting.com/athlete. h is the SHA-256 of
   its access code (letters and numbers only, upper case). d is who it is for,
   encrypted with that same code, because this repo is public. The first time a
   code is used, athlete-account.js makes the login from this list, so nobody
   has to be added by hand in admin. Codes need 12 or more random characters.
   Never put a code or a name here. */
module.exports = [
  { h: 'bb193502b04268146993f359b8a66c84aff7fd07b991707903b452e98acb060a', d: 'odx74X7e3MUlDCwD5usgxsaLUFEonW6nbfxxRh3tJKfWU35Ym+fgMGbZx+dx6ZC7KgNzmid5GZw7HYkuxczctTfG5aO0KTHFIRKY/e0X2QogIGyCXiEgOaTtES6i08GmzRGyrbC2LwydHFPO+eQb0WPqjKe4nqIG4OEvibS2wsSDfaruJWqOcmTyQWPE' },
  { h: '9fbc35013878129f3119ea9aedea6ed383e4c19ae28ab8d313f86c703c0e7eed', d: 'lQBSr4WaxJa6qwjEsjHJZ6ARogxxxW+dlHSafUZdbxwSc9BQPs3N4osCqh8duT++MoSU5ixY44Yy9Z5zfLPmZBEf3LagTxlYS9wUap6GyXcGySJtBhjRhB9kpeIU+TPO9B2As9KUypK5zxKQ6oh3m7NvglUfI261HOZpZyucmKmnVDyrS6L60wbG+EY=' },
  { h: '4163abe531fa96b22bf7784790e43d39ec0cc2617f058826eb74c50bf507b277', d: 'rjDXcpCZ9Z8SeCTILNmBIcKymBcCp8T8dPUH+n0lySuXllN6CqJZOqx4nmlBidmNnFStr0RbS+UGzajPXhOeoqbcFi+62TtnQVeXihyfJyff6183bSMQiIDb3qyZianuqwF9DJFCtjroULq60CtKKj+cqbghhB1Y59/W0lebk6KdRCSQeMZ5XwE/sYUxxHYPssHI' },
  { h: 'd3b11067645eb04d0f092a73ae485a7d8013d1623e83fbd83d4c5da8098272eb', d: 'PxmAAAxZDAeGkljU4Pm6YjXp7jixW7mrm3BCY9mUy3Jcj9So3rvAYZusa4bHGu49PVd4M4gNxX271cwZ/Lq31cAA1Ilpd4D9OjGVHd7fJjVMx5JI/1VeJgXmdn1DEav/9roYhf/SjP6ohke5y2ybeYrO2x/uzErtPFE23fAAxijSaT3obt4IIfwE52m4SZZmdKg=' }
];
